/** A change made to a file while its page is open, and where the page shows it. */
export interface Edit {
  readonly what: string;
  readonly file: string;
  readonly from: string;
  readonly to: (value: number) => string;
  readonly on: string;
  readonly property: string;
  readonly shown: (value: number) => string;
  readonly before: string;
}

const pixels = (value: number) => `${value}px`;

/** What is saved, all of it on the web client's sign-in form. */
export const EDITS: readonly Edit[] = [
  {
    what: 'a style of the kit',
    file: 'packages/ui/src/components/atoms/button/button-variants.ts',
    from: 'const CONTENT_GAP = 9;',
    to: (value) => `const CONTENT_GAP = ${value};`,
    on: 'button',
    property: 'column-gap',
    shown: pixels,
    before: '9px',
  },
  {
    what: 'a style of a screen',
    file: 'clients/web/src/features/accounts/login-form.component.tsx',
    from: "form: { width: '100%' }",
    to: (value) => `form: { width: '100%', paddingTop: ${value} }`,
    on: 'form',
    property: 'padding-top',
    shown: pixels,
    before: '0px',
  },
  {
    what: 'a colour',
    file: 'packages/ui/src/core/tokens/colors.ts',
    from: "accent: '#F4B642'",
    to: (value) => `accent: '#F4B6${value}'`,
    on: ':root',
    property: '--kroma-accent',
    shown: (value) => `#f4b6${value}`,
    before: '#f4b642',
  },
];
