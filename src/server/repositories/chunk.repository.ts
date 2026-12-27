import { prisma } from '../lib/db';
import { toVectorLiteral } from '../lib/vector';
import type { TextChunk } from '../rag/chunker';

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

  deleteByDocument(documentId: string) {
    return prisma.chunk.deleteMany({ where: { documentId } });
  },
};
