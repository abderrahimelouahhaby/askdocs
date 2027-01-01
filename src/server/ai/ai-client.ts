export const EMBEDDING_DIMENSIONS = 768;

export type ChatTurn = { role: 'user' | 'assistant'; content: string };

export type AnswerInput = { instructions: string; messages: ChatTurn[] };

export interface AiClient {
  readonly minSimilarity: number;
  embedDocuments(texts: string[]): Promise<number[][]>;
  embedQuery(text: string): Promise<number[]>;
  streamAnswer(input: AnswerInput): AsyncIterable<string>;
}
