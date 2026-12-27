import { getAiClient } from '../ai';
import { EMBEDDING_DIMENSIONS, type AiClient } from '../ai/ai-client';
import { AppError } from '../lib/errors';
import { chunkText } from '../rag/chunker';
import { extractText } from '../rag/extract-text';
import { sanitizeFilename, validateFile } from '../rag/validate-file';
import { chunkRepository } from '../repositories/chunk.repository';
import { documentRepository } from '../repositories/document.repository';

export const MAX_DOCUMENTS_PER_USER = 10;
export const EMBEDDING_BATCH_SIZE = 50;

type ProcessInput = { documentId: string; userId: string; text: string };

export async function processDocument(input: ProcessInput, aiClient: AiClient = getAiClient()) {
  try {
    const chunks = chunkText(input.text);

    for (let offset = 0; offset < chunks.length; offset += EMBEDDING_BATCH_SIZE) {
      const batch = chunks.slice(offset, offset + EMBEDDING_BATCH_SIZE);
      const embeddings = await aiClient.embedDocuments(batch.map((chunk) => chunk.content));

      if (
        embeddings.length !== batch.length ||
        embeddings.some((embedding) => embedding.length !== EMBEDDING_DIMENSIONS)
      ) {
        throw new Error('The AI returned embeddings of an unexpected shape');
      }

      await chunkRepository.saveBatch(input.documentId, input.userId, batch, embeddings);
    }

    await documentRepository.setStatus(input.documentId, 'READY');
  } catch (error) {
    console.error('Document processing failed:', error instanceof Error ? error.message : error);
    await chunkRepository.deleteByDocument(input.documentId);
    await documentRepository.setStatus(input.documentId, 'FAILED');
  }
}

export async function uploadDocument(userId: string, file: File, aiClient?: AiClient) {
  const count = await documentRepository.countByUser(userId);

  if (count >= MAX_DOCUMENTS_PER_USER) {
    throw new AppError(
      409,
      `You can keep up to ${MAX_DOCUMENTS_PER_USER} documents. Delete one first`,
    );
  }

  const bytes = new Uint8Array(await file.arrayBuffer());
  const kind = validateFile({ name: file.name, size: file.size, bytes });
  const text = await extractText(kind, bytes);

  const created = await documentRepository.create({
    userId,
    filename: sanitizeFilename(file.name),
    sizeBytes: file.size,
  });

  await processDocument({ documentId: created.id, userId, text }, aiClient);

  return (await documentRepository.findOwned(created.id, userId)) ?? created;
}

export function listDocuments(userId: string) {
  return documentRepository.listByUser(userId);
}

export async function deleteDocument(userId: string, documentId: string) {
  const deleted = await documentRepository.deleteOwned(documentId, userId);

  if (!deleted) {
    throw new AppError(404, 'Document not found');
  }
}
