import type { KeptQuery } from '@kromatv/client/query';
import { hashKey } from '@tanstack/react-query';
import { accountFolder, type OfflineOwner } from './account-folder';
import { type LogFile, logFile } from './log-file';
import { dropOldQueries, readOldQueries } from './old-queries';
import { newestLines, type QueryLine, queryLine, readLine, writeLines } from './query-lines';

const TRIM_AFTER = 8 * 1024 * 1024;

const ignore = () => undefined;

const isObject = (data: unknown): data is object => typeof data === 'object' && data !== null;

const weightOf = (lines: readonly QueryLine[]) =>
  lines.reduce((sum, { hash, body }) => sum + hash.length + body.length, 0);

/** One account's kept reads on the phone, in a log each answer adds a line to:
 *  keeping one never writes the others again. Reads and writes run one at a
 *  time, in the order they were asked. */
export class QueryVault {
  private readonly folder: string;
  private readonly log: LogFile;
  private readonly held = new WeakMap<object, QueryLine>();
  private last: Promise<unknown> = Promise.resolve();
  private grown = 0;

  constructor(owner: OfflineOwner) {
    this.folder = accountFolder(owner);
    this.log = logFile(this.folder, 'queries');
  }

  /** What each read last answered, newest first. */
  read(): Promise<KeptQuery[]> {
    return this.inTurn(async () => {
      const queries: KeptQuery[] = [];
      for (const line of await this.load()) {
        const query = readLine(line);
        if (query) {
          this.hold(query.data, line);
          queries.push(query);
        }
      }
      return queries;
    });
  }

  /** Adds an answer to the log. An answer the log holds already adds only the
   *  time it came again, or nothing when that is the same too. */
  keep(query: KeptQuery): Promise<void> {
    return this.inTurn(async () => {
      const held = this.heldOf(query);
      if (held?.at === query.at) {
        return;
      }
      const line = held ? { ...held, at: query.at, body: '' } : queryLine(query);
      const text = writeLines([line]);
      await this.log.append(text);
      this.grown += text.length;
      this.hold(query.data, line);
    });
  }

  /** Drops the answers newer ones replaced, once the log has grown enough for
   *  it to be worth a rewrite. */
  trim(): Promise<void> {
    return this.inTurn(async () => {
      if (this.grown > TRIM_AFTER) {
        await this.load();
      }
    });
  }

  private inTurn<T>(work: () => Promise<T>): Promise<T> {
    const turn = this.last.then(work);
    this.last = turn.catch(ignore);
    return turn;
  }

  private hold(data: unknown, { hash, at }: QueryLine): void {
    if (isObject(data)) {
      this.held.set(data, { hash, at, body: '' });
    }
  }

  private heldOf({ key, data }: KeptQuery): QueryLine | undefined {
    const held = isObject(data) ? this.held.get(data) : undefined;
    return held?.hash === hashKey(key) ? held : undefined;
  }

  private async load(): Promise<QueryLine[]> {
    const text = (await this.log.read()) ?? (await this.fromOldFile());
    const lines = newestLines(text, Date.now());
    if (text.length > 2 * weightOf(lines)) {
      await this.log.replace(writeLines(lines));
    }
    this.grown = 0;
    return lines;
  }

  private async fromOldFile(): Promise<string> {
    const queries = await readOldQueries(this.folder);
    const text = writeLines(queries.map(queryLine));
    if (text) {
      await this.log.replace(text);
      await dropOldQueries(this.folder);
    }
    return text;
  }
}
