import type { GoogleCastFailure } from './casting';

/** Gives the TV an order, and answers why it did not take it. */
export async function attempt(order: () => Promise<void>): Promise<GoogleCastFailure | null> {
  try {
    await order();
    return null;
  } catch {
    return 'cast.failed';
  }
}
