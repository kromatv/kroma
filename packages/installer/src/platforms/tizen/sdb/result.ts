export type Verdict = 'success' | 'failure' | 'unknown';

export interface SdbResult {
  verdict: Verdict;
  code: number | null;
  output: string;
}

const APPCMD_EXIT = /appcmd_exitcode:\s*(-?\d+)/;
const PROCESSING = /processing result\s*:\s*([A-Z_]+)\s*\[\s*(-?\d+)\s*\]/i;
const PROCESSED = /^(ok|success)/i;
const SUCCESS =
  /(install completed|uninstall completed|successfully installed|succeeded|result:\s*launched|app_id is)/i;
const FAILURE =
  /(command not found|permission denied|no such file|not installed|installation failed|failed|failure|denied|error)/i;

/**
 * Reads a device's answer to an install, launch or uninstall. `unknown` means
 * the set said nothing this parser recognises, which is a reason to try the
 * next command shape rather than to report a failure.
 */
export function parseResult(output: string): SdbResult {
  const text = output.replaceAll(/\r\n?/g, '\n').trim();
  return { ...(fromAppcmd(text) ?? fromPkgcmd(text) ?? fromWording(text)), output: text };
}

type Reading = Pick<SdbResult, 'verdict' | 'code'>;

function fromAppcmd(text: string): Reading | null {
  const printed = APPCMD_EXIT.exec(text)?.[1];
  if (printed === undefined) {
    return null;
  }
  const code = Number(printed);
  return { verdict: code === 0 ? 'success' : 'failure', code };
}

function fromPkgcmd(text: string): Reading | null {
  const [, word, printed] = PROCESSING.exec(text) ?? [];
  if (word === undefined) {
    return null;
  }
  const code = Number(printed);
  const ok = PROCESSED.test(word) && code === 0;
  return { verdict: ok ? 'success' : 'failure', code };
}

function fromWording(text: string): Reading {
  if (SUCCESS.test(text)) {
    return { verdict: 'success', code: 0 };
  }
  return { verdict: FAILURE.test(text) ? 'failure' : 'unknown', code: null };
}

export function describeResult(action: string, result: SdbResult): string {
  const tail = result.output.split('\n').filter(Boolean).slice(-3).join(' / ');
  const code = result.code === null ? '' : ` [${result.code}]`;
  const said = tail ? `: ${tail}` : '';
  return `${action} ${result.verdict}${code}${said}`;
}
