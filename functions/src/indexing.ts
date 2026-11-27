import * as admin from 'firebase-admin';
import { FieldValue } from 'firebase-admin/firestore';
import { onDocumentCreated } from 'firebase-functions/v2/firestore';
import JSZip from 'jszip';
import { PDFParse } from 'pdf-parse';

export interface IndexedChunk {
  page: number;
  text: string;
}

const MAX_CHUNK_CHARS = 1600;

function cleanText(raw: string): string {
  return raw.replace(/\s+/g, ' ').trim();
}

function splitLongText(page: number, text: string): IndexedChunk[] {
  const cleaned = cleanText(text);
  if (!cleaned) return [];
  if (cleaned.length <= MAX_CHUNK_CHARS) {
    return [{ page, text: cleaned }];
  }
  const chunks: IndexedChunk[] = [];
  let start = 0;
  while (start < cleaned.length) {
    chunks.push({
      page,
      text: cleaned.slice(start, start + MAX_CHUNK_CHARS),
    });
    start += MAX_CHUNK_CHARS;
  }
  return chunks;
}

async function extractPdfChunks(buffer: Buffer): Promise<IndexedChunk[]> {
  const parser = new PDFParse({ data: buffer });
  try {
    const result = await parser.getText();
    if (result.pages?.length) {
      return result.pages.flatMap((p) => splitLongText(p.num, p.text));
    }
    return splitLongText(1, result.text ?? '');
  } finally {
    await parser.destroy();
  }
}

function stripXmlTags(xml: string): string {
  return cleanText(
    xml
      .replace(/<\/a:p>/g, ' ')
      .replace(/<\/w:p>/g, ' ')
      .replace(/<[^>]+>/g, ' ')
      .replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"')
  );
}

async function extractPptxChunks(buffer: Buffer): Promise<IndexedChunk[]> {
  const zip = await JSZip.loadAsync(buffer);
  const slideNames = Object.keys(zip.files)
    .filter((name) => /^ppt\/slides\/slide\d+\.xml$/.test(name))
    .sort((a, b) => {
      const numA = Number(a.match(/slide(\d+)\.xml$/)?.[1] ?? 0);
      const numB = Number(b.match(/slide(\d+)\.xml$/)?.[1] ?? 0);
      return numA - numB;
    });

  const chunks: IndexedChunk[] = [];
  for (const name of slideNames) {
    const slideNumber = Number(name.match(/slide(\d+)\.xml$/)?.[1] ?? 1);
    const xml = await zip.files[name].async('string');
    const text = stripXmlTags(xml);
    chunks.push(...splitLongText(slideNumber, text));
  }
  return chunks;
}

async function extractDocxChunks(buffer: Buffer): Promise<IndexedChunk[]> {
  const zip = await JSZip.loadAsync(buffer);
  const docFile = zip.files['word/document.xml'];
  if (!docFile) return [];
  const xml = await docFile.async('string');
  const text = stripXmlTags(xml);
  // Group into pseudo-pages of ~1600 chars for page-level citations
  const rawChunks = splitLongText(1, text);
  return rawChunks.map((chunk, idx) => ({
    page: idx + 1,
    text: chunk.text,
  }));
}

export async function extractChunksFromBuffer(
  buffer: Buffer,
  mimeType: string
): Promise<IndexedChunk[]> {
  if (mimeType === 'application/pdf') {
    return extractPdfChunks(buffer);
  }
  if (
    mimeType ===
    'application/vnd.openxmlformats-officedocument.presentationml.presentation'
  ) {
    return extractPptxChunks(buffer);
  }
  if (
    mimeType ===
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  ) {
    return extractDocxChunks(buffer);
  }
  return [];
}

export async function indexMaterialDocument(
  materialId: string,
  materialData: {
    courseId: string;
    title: string;
    storagePath: string;
    mimeType: string;
  }
): Promise<IndexedChunk[]> {
  const bucket = admin.storage().bucket();
  const file = bucket.file(materialData.storagePath);
  const [exists] = await file.exists();
  if (!exists) {
    return [];
  }

  const [buffer] = await file.download();
  const chunks = await extractChunksFromBuffer(buffer, materialData.mimeType);

  await admin.firestore().collection('aiIndex').doc(materialId).set({
    materialId,
    courseId: materialData.courseId,
    materialTitle: materialData.title,
    chunks,
    updatedAt: FieldValue.serverTimestamp(),
  });

  return chunks;
}

/**
 * Automatically indexes newly created materials into aiIndex/{materialId}.
 */
export const onMaterialCreatedIndex = onDocumentCreated(
  'materials/{materialId}',
  async (event) => {
    const materialId = event.params.materialId;
    const data = event.data?.data();
    if (!data || data.status === 'removed') return;

    try {
      await indexMaterialDocument(materialId, {
        courseId: String(data.courseId ?? ''),
        title: String(data.title ?? ''),
        storagePath: String(data.storagePath ?? ''),
        mimeType: String(data.mimeType ?? 'application/pdf'),
      });
    } catch (err) {
      console.error(`Failed to index material ${materialId}:`, err);
    }
  }
);
