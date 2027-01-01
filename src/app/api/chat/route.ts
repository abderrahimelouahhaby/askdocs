import { createUIMessageStream, createUIMessageStreamResponse } from 'ai';
import { chatRequestSchema } from '@/schemas/chat';
import { handleRoute, requireApiSession } from '@/server/lib/api';
import { parseOrThrow } from '@/server/lib/validation';
import { startChat } from '@/server/services/chat.service';
import type { ChatMessage } from '@/types/chat';

export const maxDuration = 60;

export function POST(request: Request) {
  return handleRoute(async () => {
    const session = await requireApiSession();
    const body = parseOrThrow(chatRequestSchema, await request.json().catch(() => null));
    const chat = await startChat(session.user.id, body);

    const stream = createUIMessageStream<ChatMessage>({
      execute: async ({ writer }) => {
        writer.write({ type: 'start' });
        writer.write({ type: 'data-conversation', data: chat.conversation });
        writer.write({ type: 'data-sources', data: chat.sources });
        writer.write({ type: 'text-start', id: 'answer' });

        for await (const delta of chat.answer) {
          writer.write({ type: 'text-delta', id: 'answer', delta });
        }

        writer.write({ type: 'text-end', id: 'answer' });
        writer.write({ type: 'finish' });
      },
      onError: (error) => {
        console.error('Chat failed:', error instanceof Error ? error.message : error);
        return 'The answer could not be finished. Please try again.';
      },
    });

    return createUIMessageStreamResponse({ stream });
  });
}
