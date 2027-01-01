import type { UIMessage } from 'ai';

export type ChatSource = {
  number: number;
  filename: string;
  position: number;
  snippet: string;
};

export type ChatMessage = UIMessage<
  never,
  {
    conversation: { id: string; title: string };
    sources: ChatSource[];
  }
>;
