import { z } from 'zod';
import { costOf, type Usage } from './spending';

/** How much the copies may cost, in millionths of a dollar, and how many run at once: in all,
 * and for one address. */
export interface Limits {
  month: number;
  day: number;
  copies: number;
  copiesEach: number;
}

const Running = z.object({ heardAt: z.number(), from: z.string() });

const Book = z.object({
  day: z.string(),
  spentToday: z.number(),
  spentThisMonth: z.number(),
  running: z.record(z.string(), Running),
});
export type Book = z.infer<typeof Book>;

const SILENT_AFTER_MS = 5 * 60_000;

const dayOf = (now: number) => new Date(now).toISOString().slice(0, 10);
const monthOf = (day: string) => day.slice(0, 7);

function newBook(now: number): Book {
  return { day: dayOf(now), spentToday: 0, spentThisMonth: 0, running: {} };
}

/** The book as it stands at `now`: a new day and a new month start from nothing, and a copy
 * that said nothing for five minutes is gone. */
export function openBook(stored: unknown, now: number): Book {
  const book = Book.safeParse(stored).data ?? newBook(now);
  const day = dayOf(now);
  const running = Object.fromEntries(
    Object.entries(book.running).filter(([, { heardAt }]) => now - heardAt < SILENT_AFTER_MS),
  );
  return {
    day,
    spentToday: day === book.day ? book.spentToday : 0,
    spentThisMonth: monthOf(day) === monthOf(book.day) ? book.spentThisMonth : 0,
    running,
  };
}

function hasMoney(book: Book, limits: Limits): boolean {
  return book.spentThisMonth < limits.month && book.spentToday < limits.day;
}

/** Whether one more copy may start for a visitor who comes from `from`. */
export function hasRoom(book: Book, limits: Limits, from: string): boolean {
  const running = Object.values(book.running);
  const theirs = running.filter((copy) => copy.from === from);
  return (
    hasMoney(book, limits) && running.length < limits.copies && theirs.length < limits.copiesEach
  );
}

/** The book with what `copy` used, and whether it may go on. */
export function charge(
  book: Book,
  { copy, usage, now }: { copy: string; usage: Usage; now: number },
  limits: Limits,
): { book: Book; mayGoOn: boolean } {
  const cost = costOf(usage);
  const charged: Book = {
    ...book,
    spentToday: book.spentToday + cost,
    spentThisMonth: book.spentThisMonth + cost,
    running: { ...book.running, [copy]: { from: '', ...book.running[copy], heardAt: now } },
  };
  return { book: charged, mayGoOn: hasMoney(charged, limits) };
}

/** The book once `copy` is gone. */
export function strike(book: Book, copy: string): Book {
  const { [copy]: _gone, ...running } = book.running;
  return { ...book, running };
}
