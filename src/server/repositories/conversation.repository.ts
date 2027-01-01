import type { ChatSource } from '../../types/chat';
import { prisma } from '../lib/db';

type Exchange = {
  conversationId: string;
  isNew: boolean;
  userId: string;
  title: string;
  question: string;
  askedAt: Date;
  answer: string;
  sources: ChatSource[];
};

export const conversationRepository = {
  findOwned(id: string, userId: string) {
    return prisma.conversation.findFirst({
      where: { id, userId },
      select: { id: true, title: true },
    });
  },

  async listRecentMessages(conversationId: string, limit: number) {
    const messages = await prisma.message.findMany({
      where: { conversationId },
      orderBy: { createdAt: 'desc' },
      take: limit,
      select: { role: true, content: true },
    });

    return messages.reverse();
  },

  async saveExchange(exchange: Exchange) {
    const { conversationId, userId, title, askedAt } = exchange;
    const answeredAt = new Date(Math.max(Date.now(), askedAt.getTime() + 1));

    await prisma.$transaction([
      exchange.isNew
        ? prisma.conversation.create({ data: { id: conversationId, userId, title } })
        : prisma.conversation.update({
            where: { id: conversationId, userId },
            data: { updatedAt: answeredAt },
          }),
      prisma.message.createMany({
        data: [
          { conversationId, role: 'USER', content: exchange.question, createdAt: askedAt },
          {
            conversationId,
            role: 'ASSISTANT',
            content: exchange.answer,
            sources: exchange.sources,
            createdAt: answeredAt,
          },
        ],
      }),
    ]);
  },
};
