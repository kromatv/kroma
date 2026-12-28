/** Why a request does not reach the visitor's copy of the server. */
export type Refusal = 'closed' | 'upload';

interface Closed {
  method?: string;
  path: RegExp;
}

// Whatever fetches from the internet, takes a file, replaces the program, sends a message or
// offers a way around this Worker.
const CLOSED: readonly Closed[] = [
  { path: /^\/api\/admin\/store\/(install|inspect|plan|update|registry)/ },
  { path: /^\/api\/admin\/store\/[^/]+$/, method: 'DELETE' },
  { path: /^\/api\/admin\/modules\/[^/]+\/(dev-entry|reinstall)$/ },
  { path: /^\/api\/admin\/updates\/(check|install)$/ },
  { path: /^\/api\/admin\/server\/restart$/ },
  { path: /^\/api\/admin\/backup\/(import|export)/ },
  { path: /^\/api\/admin\/settings\/(smtp|relay)-test$/ },
  { path: /^\/api\/admin\/sign-in(\/|$)/, method: 'PUT' },
  { path: /^\/api\/admin\/sign-in\// },
  { path: /^\/api\/admin\/llm(\/|$)/, method: 'PUT' },
  { path: /^\/api\/admin\/llm\// },
  { path: /^\/api\/admin\/importers\/[^/]+\// },
  { path: /^\/api\/admin\/imports(\/|$)/, method: 'POST' },
  { path: /^\/api\/admin\/notifications\/image$/ },
  { path: /^\/api\/items\/[^/]+\/download/ },
  { path: /^\/api\/server\/direct/ },
];

const LARGEST_BODY = 64 * 1024;

const READS = new Set(['GET', 'HEAD', 'OPTIONS']);

/** The path as the strictest server could read it. Null for one that is not even text. */
function plainPath(url: string): string | null {
  try {
    return decodeURIComponent(new URL(url).pathname).replace(/\/{2,}/g, '/');
  } catch {
    return null;
  }
}

function isClosed(method: string, path: string | null): boolean {
  if (path === null) {
    return true;
  }
  return CLOSED.some((rule) => (rule.method ?? method) === method && rule.path.test(path));
}

function isUpload(headers: Headers): boolean {
  const type = headers.get('content-type');
  const length = headers.get('content-length');
  const isJson = type === null || /^application\/json\b/i.test(type);
  if (headers.has('transfer-encoding') || (length === null && type !== null)) {
    return true;
  }
  const size = Number(length ?? 0);
  return !isJson || Number.isNaN(size) || size > LARGEST_BODY;
}

/** Whether a visitor's request may reach their own copy. Nothing but short JSON is ever taken
 * in, so no file can be. */
export function refusalOf(request: Request): Refusal | null {
  if (isClosed(request.method, plainPath(request.url))) {
    return 'closed';
  }
  if (!READS.has(request.method) && isUpload(request.headers)) {
    return 'upload';
  }
  return null;
}
