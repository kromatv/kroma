import { describe, expect, it, vi } from 'vitest';
import { thenUndo } from './then-undo';

describe('thenUndo', () => {
  it('undoes once the work is done, and once only', async () => {
    const undo = vi.fn();

    const answer = await thenUndo(async () => {
      expect(undo).not.toHaveBeenCalled();
      return 4;
    }, undo);

    expect(answer).toBe(4);
    expect(undo).toHaveBeenCalledOnce();
    expect(process.listeners('exit')).not.toContain(undo);
  });

  it('undoes when the work fails', async () => {
    const undo = vi.fn();

    await expect(thenUndo(() => Promise.reject(new Error('lost')), undo)).rejects.toThrow('lost');

    expect(undo).toHaveBeenCalledOnce();
  });

  it('undoes when the command is stopped in the middle', async () => {
    const undo = vi.fn();

    await thenUndo(async () => {
      expect(process.listeners('exit')).toContain(undo);
    }, undo);
  });
});
