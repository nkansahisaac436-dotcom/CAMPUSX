import { httpsCallable } from 'firebase/functions';
import { functions } from '@/config/firebase';

export type SphereAiMode = 'qa' | 'summary' | 'quiz';

export interface AiCitation {
  materialId: string;
  materialTitle: string;
  page: number;
}

export interface SphereQuizQuestion {
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
  citation: AiCitation;
}

export interface SphereAiResponse {
  answer: string;
  citations: AiCitation[];
  questions: SphereQuizQuestion[];
}

export async function querySphereAi(params: {
  courseId: string;
  materialId?: string;
  mode: SphereAiMode;
  prompt?: string;
  questionCount?: number;
}): Promise<SphereAiResponse> {
  const fn = httpsCallable<typeof params, SphereAiResponse>(
    functions,
    'askSphereAi'
  );
  const res = await fn(params);
  return res.data;
}
