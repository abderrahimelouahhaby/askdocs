import { AppError } from '../lib/errors';
import { usageRepository } from '../repositories/usage.repository';

export const MAX_MESSAGES_PER_DAY = 30;

export async function consumeMessage(userId: string) {
  const allowed = await usageRepository.tryAddMessage(userId, MAX_MESSAGES_PER_DAY);

  if (!allowed) {
    throw new AppError(
      429,
      `You reached your limit of ${MAX_MESSAGES_PER_DAY} questions for today. Come back tomorrow`,
    );
  }
}
