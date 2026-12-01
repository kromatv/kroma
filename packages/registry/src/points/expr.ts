export const PRIMITIVES = [
  'string',
  'bool',
  'u8',
  'u16',
  'u32',
  'u64',
  'i32',
  'i64',
  'f32',
  'f64',
  'json',
  'unit',
  'bytes',
] as const;
export type Primitive = (typeof PRIMITIVES)[number];

/** A parsed type expression of a contract file. */
export type Expr =
  | { kind: 'primitive'; name: Primitive }
  | { kind: 'ref'; name: string }
  | { kind: 'optional'; of: Expr }
  | { kind: 'list'; of: Expr }
  | { kind: 'map'; of: Expr };

interface Read {
  expr: Expr;
  end: number;
}

const WORD = /^[A-Za-z][A-Za-z0-9]*/;

const PRIMITIVE_WORDS: ReadonlySet<string> = new Set(PRIMITIVES);

function isPrimitive(word: string): word is Primitive {
  return PRIMITIVE_WORDS.has(word);
}

function readWord(text: string, at: number): Read | null {
  const word = WORD.exec(text.slice(at))?.[0];
  if (word === undefined) {
    return null;
  }
  const expr: Expr = isPrimitive(word)
    ? { kind: 'primitive', name: word }
    : { kind: 'ref', name: word };
  return { expr, end: at + word.length };
}

function readBase(text: string, at: number): Read | null {
  const open = text[at];
  if (open !== '[' && open !== '{') {
    return readWord(text, at);
  }
  const inner = readExpr(text, at + 1);
  const close = open === '[' ? ']' : '}';
  if (!inner || text[inner.end] !== close) {
    return null;
  }
  return { expr: { kind: open === '[' ? 'list' : 'map', of: inner.expr }, end: inner.end + 1 };
}

function readExpr(text: string, at: number): Read | null {
  const base = readBase(text, at);
  if (!base || text[base.end] !== '?') {
    return base;
  }
  return { expr: { kind: 'optional', of: base.expr }, end: base.end + 1 };
}

/** `string`, `Status?`, `[string]`, `{u64}` and their nestings, or `null` when
 *  the text is not one expression with nothing around it. */
export function parseExpr(text: string): Expr | null {
  const read = readExpr(text, 0);
  return read?.end === text.length ? read.expr : null;
}

/** The type names an expression reaches, at any depth. */
export function refsOf(expr: Expr): string[] {
  if (expr.kind === 'primitive') {
    return [];
  }
  return expr.kind === 'ref' ? [expr.name] : refsOf(expr.of);
}

/** The expression written back as the file spells it. */
export function exprText(expr: Expr): string {
  if (expr.kind === 'primitive' || expr.kind === 'ref') {
    return expr.name;
  }
  const inner = exprText(expr.of);
  if (expr.kind === 'optional') {
    return `${inner}?`;
  }
  return expr.kind === 'list' ? `[${inner}]` : `{${inner}}`;
}
