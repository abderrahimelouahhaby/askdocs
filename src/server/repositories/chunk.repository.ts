import { prisma } from '../lib/db';
import { toVectorLiteral } from '../lib/vector';
import type { TextChunk } from '../rag/chunker';
export type ChunkMatch = {
  chunkId: string;
  documentId: string;
  filename: string;
  position: number;
  content: string;
  similarity: number;
};
export const chunkRepository = {
  async saveBatch(documentId: string, userId: string, chunks: TextChunk[], embeddings: number[][]) {
    const created = await prisma.chunk.createManyAndReturn({
      data: chunks.map((chunk) => ({
        documentId,
        userId,
        position: chunk.position,
        content: chunk.content,
      })),
      select: { id: true, position: true },
    });

    const embeddingByPosition = new Map(
      chunks.map((chunk, index) => [chunk.position, embeddings[index]]),
    );

    const updates = created.map((row) => {
      const embedding = embeddingByPosition.get(row.position);

      if (!embedding) {
        throw new Error('Missing embedding for a saved chunk');
      }

      return prisma.$executeRaw`UPDATE "Chunk" SET embedding = ${toVectorLiteral(embedding)}::vector WHERE id = ${row.id}`;
    });

    await prisma.$transaction(updates);
  },
  searchByUser(userId: string, embedding: number[], limit: number) {
    const question = toVectorLiteral(embedding);

    return prisma.$queryRaw<ChunkMatch[]>`
      SELECT
        c.id AS "chunkId",
        c."documentId",
        d.filename,
        c.position,
        c.content,
        1 - (c.embedding <=> ${question}::vector) AS similarity
      FROM "Chunk" c
      JOIN "Document" d ON d.id = c."documentId"
      WHERE c."userId" = ${userId}
        AND d."userId" = ${userId}
        AND d.status = 'READY'
        AND c.embedding IS NOT NULL
      ORDER BY c.embedding <=> ${question}::vector
      LIMIT ${limit}`;
  },
  deleteByDocument(documentId: string) {
    return prisma.chunk.deleteMany({ where: { documentId } });
  },
};
