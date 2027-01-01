import { z } from 'zod';

export const MAX_MESSAGE_LENGTH = 2000;

export const chatRequestSchema = z.object({
  conversationId: z.string().min(1).max(64).optional(),
  message: z
    .string()
    .trim()
    .min(1, 'Write a question first')
    .max(MAX_MESSAGE_LENGTH, `Your question can have up to ${MAX_MESSAGE_LENGTH} characters`),
});

export type ChatRequest = z.infer<typeof chatRequestSchema>;
