/** The children of a string: words, or a few of them side by side. */
export type Words = string | number | Array<string | number>;

const isWord = (child: unknown): child is string | number =>
  typeof child === 'string' || typeof child === 'number';

/** Whether `children` holds words and no element. */
export const isWords = (children: unknown): children is Words | null | undefined =>
  children == null || isWord(children) || (Array.isArray(children) && children.every(isWord));
