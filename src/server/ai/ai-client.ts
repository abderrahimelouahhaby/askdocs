export const EMBEDDING_DIMENSIONS = 768;

export interface AiClient {
  embedDocuments(texts: string[]): Promise<number[][]>;
  embedQuery(text: string): Promise<number[]>;
}
