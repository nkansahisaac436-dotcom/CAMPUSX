import * as admin from 'firebase-admin';
import { FieldValue, Timestamp } from 'firebase-admin/firestore';
import { HttpsError, onCall } from 'firebase-functions/v2/https';
import { IndexedChunk, indexMaterialDocument } from './indexing';

const NOT_FOUND_MESSAGE = "I couldn't find that in your course materials.";
const MAX_REQUESTS_PER_HOUR = 25;
const ONE_HOUR_MS = 60 * 60 * 1000;

type AiMode = 'qa' | 'summary' | 'quiz';

export interface AiCitation {
  materialId: string;
  materialTitle: string;
  page: number;
}

export interface QuizQuestion {
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
  citation: AiCitation;
}

interface ChunkWithSource extends IndexedChunk {
  materialId: string;
  materialTitle: string;
}

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length > 2);
}

export function selectRelevantChunks(
  allChunks: ChunkWithSource[],
  mode: AiMode,
  queryText: string,
  limit = 10
): ChunkWithSource[] {
  if (allChunks.length <= limit) return allChunks;

  if (mode === 'summary' || mode === 'quiz') {
    // Sample evenly across the document(s) so summaries and quizzes cover all topics
    const step = allChunks.length / limit;
    const sampled: ChunkWithSource[] = [];
    for (let i = 0; i < limit; i += 1) {
      sampled.push(allChunks[Math.floor(i * step)]);
    }
    return sampled;
  }

  const queryTerms = tokenize(queryText);
  if (queryTerms.length === 0) {
    return allChunks.slice(0, limit);
  }

  const scored = allChunks.map((chunk) => {
    const lower = chunk.text.toLowerCase();
    let score = 0;
    for (const term of queryTerms) {
      if (lower.includes(term)) score += 1;
    }
    return { chunk, score };
  });

  scored.sort((a, b) => b.score - a.score);
  const top = scored.filter((s) => s.score > 0).slice(0, limit);
  return top.length > 0 ? top.map((t) => t.chunk) : allChunks.slice(0, limit);
}

async function enforceUserRateLimit(uid: string): Promise<void> {
  const db = admin.firestore();
  const limitRef = db.collection('aiRateLimits').doc(uid);
  const now = Date.now();

  await db.runTransaction(async (tx) => {
    const snap = await tx.get(limitRef);
    const data = snap.data();
    const windowStart =
      data?.windowStart instanceof Timestamp
        ? data.windowStart.toMillis()
        : 0;
    const count = Number(data?.count ?? 0);

    if (now - windowStart > ONE_HOUR_MS) {
      tx.set(limitRef, {
        windowStart: Timestamp.fromMillis(now),
        count: 1,
      });
      return;
    }

    if (count >= MAX_REQUESTS_PER_HOUR) {
      throw new HttpsError(
        'resource-exhausted',
        'Hourly Sphere AI limit reached. Please wait a little while and try again.'
      );
    }

    tx.update(limitRef, { count: FieldValue.increment(1) });
  });
}

async function callGemini(prompt: string, expectJson: boolean): Promise<string> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'your-gemini-api-key') {
    throw new HttpsError(
      'failed-precondition',
      'Sphere AI is not configured yet. Set GEMINI_API_KEY in functions/.env.'
    );
  }

  const model = process.env.GEMINI_MODEL || 'gemini-2.5-flash';
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(
    apiKey
  )}`;

  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      generationConfig: {
        temperature: 0.2,
        ...(expectJson ? { responseMimeType: 'application/json' } : {}),
      },
    }),
  });

  if (response.status === 429) {
    throw new HttpsError(
      'resource-exhausted',
      'Sphere AI is busy right now due to API quota limits. Please try again in a moment.'
    );
  }

  if (!response.ok) {
    const errText = await response.text();
    console.error('Gemini API error:', response.status, errText);
    throw new HttpsError(
      'unavailable',
      'Sphere AI could not reach the language model right now. Please try again.'
    );
  }

  const json = (await response.json()) as {
    candidates?: Array<{
      content?: { parts?: Array<{ text?: string }> };
    }>;
  };
  const text = json.candidates?.[0]?.content?.parts?.[0]?.text ?? '';
  return text.trim();
}

export const askSphereAi = onCall(async (request) => {
  if (!request.auth) {
    throw new HttpsError('unauthenticated', 'Authentication is required.');
  }
  if (request.auth.token.status !== 'active') {
    throw new HttpsError('permission-denied', 'Only active accounts can use Sphere AI.');
  }

  const courseId = String(request.data?.courseId ?? '').trim();
  const materialId = request.data?.materialId
    ? String(request.data.materialId).trim()
    : '';
  const mode = String(request.data?.mode ?? 'qa') as AiMode;
  const userPrompt = String(request.data?.prompt ?? '').trim();
  const questionCount = Math.min(
    Math.max(Number(request.data?.questionCount ?? 5), 3),
    10
  );

  if (!courseId || !['qa', 'summary', 'quiz'].includes(mode)) {
    throw new HttpsError('invalid-argument', 'Valid courseId and mode are required.');
  }
  if (mode === 'qa' && !userPrompt) {
    throw new HttpsError('invalid-argument', 'Please enter a question.');
  }

  await enforceUserRateLimit(request.auth.uid);

  const db = admin.firestore();
  const courseSnap = await db.collection('courses').doc(courseId).get();
  if (!courseSnap.exists) {
    throw new HttpsError('not-found', 'Course not found.');
  }
  const courseData = courseSnap.data()!;

  // Fetch only PUBLISHED materials belonging to this course
  let matDocs: FirebaseFirestore.QueryDocumentSnapshot[];
  if (materialId) {
    const singleSnap = await db.collection('materials').doc(materialId).get();
    if (
      !singleSnap.exists ||
      singleSnap.data()?.courseId !== courseId ||
      singleSnap.data()?.status !== 'published'
    ) {
      return {
        answer: NOT_FOUND_MESSAGE,
        citations: [],
        questions: [],
      };
    }
    matDocs = [singleSnap as FirebaseFirestore.QueryDocumentSnapshot];
  } else {
    const matsSnap = await db
      .collection('materials')
      .where('courseId', '==', courseId)
      .where('status', '==', 'published')
      .get();
    matDocs = matsSnap.docs;
  }

  if (matDocs.length === 0) {
    return {
      answer: NOT_FOUND_MESSAGE,
      citations: [],
      questions: [],
    };
  }

  // Gather indexed chunks from aiIndex; index on demand if missing
  const allChunks: ChunkWithSource[] = [];
  for (const matDoc of matDocs) {
    const matData = matDoc.data();
    const indexSnap = await db.collection('aiIndex').doc(matDoc.id).get();
    let chunks: IndexedChunk[] = [];

    if (indexSnap.exists) {
      chunks = (indexSnap.data()?.chunks ?? []) as IndexedChunk[];
    } else if (matData.storagePath) {
      try {
        chunks = await indexMaterialDocument(matDoc.id, {
          courseId,
          title: String(matData.title ?? ''),
          storagePath: String(matData.storagePath ?? ''),
          mimeType: String(matData.mimeType ?? 'application/pdf'),
        });
      } catch {
        chunks = [];
      }
    }

    for (const c of chunks) {
      if (c.text?.trim()) {
        allChunks.push({
          materialId: matDoc.id,
          materialTitle: String(matData.title ?? 'Course Material'),
          page: Number(c.page) || 1,
          text: c.text,
        });
      }
    }
  }

  if (allChunks.length === 0) {
    return {
      answer: NOT_FOUND_MESSAGE,
      citations: [],
      questions: [],
    };
  }

  const selected = selectRelevantChunks(
    allChunks,
    mode,
    userPrompt,
    mode === 'qa' ? 8 : 10
  );

  const contextBlock = selected
    .map(
      (c, i) =>
        `[Excerpt ${i + 1} | materialId="${c.materialId}" | title="${c.materialTitle}" | page=${c.page}]\n${c.text}`
    )
    .join('\n\n');

  const courseLabel = `${courseData.code ?? ''} ${courseData.title ?? ''}`.trim();

  if (mode === 'quiz') {
    const quizPrompt = `You are Sphere AI, a strict curriculum-grounded study assistant for Pentecost University.
Course: ${courseLabel}

RULES:
1. Create exactly ${questionCount} multiple-choice practice questions grounded ONLY in the excerpts below.
2. Each question must have 4 options, 1 correctIndex (0-3), a brief explanation based only on the excerpts, and a citation referencing the exact materialId, materialTitle, and page number from the excerpt.
3. Return ONLY valid JSON matching this schema:
{
  "questions": [
    {
      "question": "string",
      "options": ["A", "B", "C", "D"],
      "correctIndex": 0,
      "explanation": "string",
      "citation": { "materialId": "string", "materialTitle": "string", "page": 1 }
    }
  ]
}

COURSE MATERIAL EXCERPTS:
${contextBlock}`;

    const raw = await callGemini(quizPrompt, true);
    try {
      const parsed = JSON.parse(raw) as { questions?: QuizQuestion[] };
      const questions = Array.isArray(parsed.questions) ? parsed.questions : [];
      if (questions.length === 0) {
        return { answer: NOT_FOUND_MESSAGE, citations: [], questions: [] };
      }
      return {
        answer: `Generated ${questions.length} practice questions from your ${courseLabel} materials.`,
        citations: questions.map((q) => q.citation).filter(Boolean),
        questions,
      };
    } catch {
      throw new HttpsError(
        'internal',
        'Could not format practice quiz. Please try again.'
      );
    }
  }

  const taskInstruction =
    mode === 'summary'
      ? `Provide a clear, structured study summary of these ${courseLabel} course materials.`
      : `Answer the student's question accurately using ONLY the excerpts below.\nStudent question: ${userPrompt}`;

  const qaPrompt = `You are Sphere AI, a strict curriculum-grounded study assistant for Pentecost University.
Course: ${courseLabel}

CRITICAL GROUNDING RULES:
1. Answer ONLY from the provided course material excerpts. Do NOT use external knowledge or invent facts.
2. If the answer cannot be found in the provided excerpts, set "found" to false and "answer" to "${NOT_FOUND_MESSAGE}".
3. Every answer must include accurate citations from the excerpts used (materialId, materialTitle, page).
4. Return ONLY valid JSON matching this schema:
{
  "found": true,
  "answer": "string",
  "citations": [{ "materialId": "string", "materialTitle": "string", "page": 1 }]
}

TASK:
${taskInstruction}

COURSE MATERIAL EXCERPTS:
${contextBlock}`;

  const raw = await callGemini(qaPrompt, true);
  try {
    const parsed = JSON.parse(raw) as {
      found?: boolean;
      answer?: string;
      citations?: AiCitation[];
    };
    if (parsed.found === false || !parsed.answer?.trim()) {
      return { answer: NOT_FOUND_MESSAGE, citations: [], questions: [] };
    }
    const answerText = parsed.answer.trim();
    if (answerText === NOT_FOUND_MESSAGE) {
      return { answer: NOT_FOUND_MESSAGE, citations: [], questions: [] };
    }
    const citations = Array.isArray(parsed.citations) ? parsed.citations : [];
    return {
      answer: answerText,
      citations,
      questions: [],
    };
  } catch {
    // Fallback if model returned plain text
    return {
      answer: raw || NOT_FOUND_MESSAGE,
      citations: selected.slice(0, 3).map((s) => ({
        materialId: s.materialId,
        materialTitle: s.materialTitle,
        page: s.page,
      })),
      questions: [],
    };
  }
});
