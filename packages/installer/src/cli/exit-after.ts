import { messageOf } from '../shared/message-of';

export async function exitAfter(work: number | Promise<number>): Promise<never> {
  try {
    return process.exit(await work);
  } catch (error) {
    console.error(messageOf(error));
    return process.exit(1);
  }
}
