export const EMBEDDING_DIMENSIONS = 768;

export interface AiClient {
  readonly minSimilarity: number;
  embedDocuments(texts: string[]): Promise<number[][]>;
  embedQuery(text: string): Promise<number[]>;
}
