import { z } from 'zod';

const MAX_REQUEST_BYTES = 16 * 1024 * 1024;

const select = z.object({ op: z.literal('select'), file: z.string().nonempty() });

const run = z.object({
  op: z.literal('run'),
  file: z.string().nonempty(),
  text: z.string().nullable(),
  tests: z.array(z.string().nonempty()),
});

const request = z.discriminatedUnion('op', [select, run]);

export type SelectRequest = z.infer<typeof select>;
export type RunRequest = z.infer<typeof run>;
export type Request = z.infer<typeof request>;

export interface Selected {
  tests: string[];
  passed: boolean;
  seconds: number;
  output: string;
}

export interface Ran {
  failed: boolean;
  seconds: number;
}

/** One request line from the mutation bridge, refused when it is not one the engine answers. */
export function parseRequest(line: string): Request {
  if (line.length > MAX_REQUEST_BYTES) {
    throw new Error(`a request of ${line.length} bytes is over the ${MAX_REQUEST_BYTES} limit`);
  }
  return request.parse(JSON.parse(line));
}
