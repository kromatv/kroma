import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { ModuleLoader } from '../atomic/module-scope.ts';
import { bindModule } from './index.ts';

const repoRoot = fileURLToPath(new URL('../../../..', import.meta.url));

const SCREEN = join(repoRoot, 'clients/web/src/features/title/title.tsx');

const loader = new ModuleLoader({ repoRoot });

const bind = (source: string, file = SCREEN) => bindModule(source, file, loader)?.code ?? null;

const KIT = "import { Box, styles, sv } from '@kromatv/ui/kit';\n";

const SET = `${KIT}const s = styles({ row: { p: 4 } });\n`;

const RECIPE = `${KIT}const button = sv({ base: { p: 4 } });\n`;

const HOOK = "import { useStyles as useKitStyles } from '@kromatv/ui/kit';";

const SV_HOOK = "import { useSv as useKitSv } from '@kromatv/ui/kit';";

describe('binding the styles a component reads', () => {
  it('binds a set at the top of the component that reads it', () => {
    const out = bind(`${SET}export function Title() {\n  return <Box style={s.row} />;\n}\n`);

    expect(out).toBe(
      `${HOOK}${SET}export function Title() { const s$ = useKitStyles(s);\n  return <Box style={s$.row} />;\n}\n`,
    );
  });

  it('gives a component written as an expression a body', () => {
    const out = bind(`${SET}const Title = () => (<Box style={s.row} />);\n`);

    expect(out).toBe(
      `${HOOK}${SET}const Title = () => { const s$ = useKitStyles(s); return ((<Box style={s$.row} />)); };\n`,
    );
  });

  it('binds what a hook returns directly', () => {
    const out = bind(`${SET}const useRow = () => s.row;\n`);

    expect(out).toContain('const useRow = () => { const s$ = useKitStyles(s); return (s$.row); };');
  });

  it('binds a recipe where it is called and passes it on as it is', () => {
    const out = bind(
      `${RECIPE}function Go() { return <Field recipe={button} style={button().root} />; }\n`,
    );

    expect(out).toContain(SV_HOOK);
    expect(out).toContain('function Go() { const button$ = useKitSv(button);');
    expect(out).toContain('<Field recipe={button} style={button$().root} />');
  });

  it.each([
    ['[]', '[s$]'],
    ['[gap]', '[gap, s$]'],
    ['[gap, s.row]', '[gap, s$.row, s$]'],
  ])('reads again what %s keeps when the style changes', (written, bound) => {
    const out = bind(
      `${SET}function Go() { const all = React.useMemo(() => [s.row, s.row], ${written}); }\n`,
    );

    expect(out).toContain(`useMemo(() => [s$.row, s$.row], ${bound})`);
  });

  it('leaves the arguments of any other hook alone', () => {
    const out = bind(`${SET}function Go() { return useFade(() => s.row, [0, 1]); }\n`);

    expect(out).toContain('useFade(() => s$.row, [0, 1])');
  });

  it.each(['s', '...s', '{ s }', '{ set: s }', '{ s = {} }', '{ a, ...s }', '[s]', '[a, ...s]'])(
    'leaves a name the parameters hide alone: (%s)',
    (parameters) => {
      const out = bind(`${SET}function Go(${parameters}) { return <Box style={s.row} />; }\n`);

      expect(out).toBeNull();
    },
  );

  it('binds two styles in one statement', () => {
    const out = bind(
      `${SET}const t = styles({ b: {} });\nfunction Go() { return <Box style={[s.row, t.b]} />; }\n`,
    );

    expect(out).toContain('const s$ = useKitStyles(s), t$ = useKitStyles(t);');
  });

  it('binds in the outermost component, for a callback it renders with', () => {
    const out = bind(
      `${SET}function List() { return <Rail render={() => <Box style={s.row} />} />; }\n`,
    );

    expect(out).toContain(
      'function List() { const s$ = useKitStyles(s); return <Rail render={() => <Box style={s$.row} />} />; }',
    );
  });

  it.each([
    'memo(function Card() { X })',
    'memo(() => { X })',
    'React.forwardRef((p, ref) => { X })',
  ])('reads the name of a component through %s', (component) => {
    const body = 'return <Box style={s.row} />;';

    const out = bind(`${SET}const Card = ${component.replace('X', body)};\n`);

    expect(out).toContain('{ const s$ = useKitStyles(s); return <Box style={s$.row} />; }');
  });

  it('keeps a directive first', () => {
    const out = bind(`${SET}function Go() { 'use no memo'; return <Box style={s.row} />; }\n`);

    expect(out).toContain("{ 'use no memo'; const s$ = useKitStyles(s); return");
  });

  it('binds a set handed on whole, and one written as a short property', () => {
    const out = bind(`${SET}function Go() { return <Rows look={s} all={{ s, set: s }} />; }\n`);

    expect(out).toContain('<Rows look={s$} all={{ s: s$, set: s$ }} />');
  });

  it('binds a set handed to a function that takes no scope', () => {
    const out = bind(`${SET}function Go() { return <Box style={pick(s)} />; }\n`);

    expect(out).toContain('style={pick(s$)}');
  });

  it('reads through a cast', () => {
    const out = bind(`${SET}function Go() { return <Box style={s.row as Row} />; }\n`);

    expect(out).toContain('style={s$.row as Row}');
  });

  it('finds the dependencies of a hook that takes them third', () => {
    const out = bind(`${SET}function Go() { useImperativeHandle(ref, () => s.row, []); }\n`);

    expect(out).toContain('useImperativeHandle(ref, () => s$.row, [s$])');
  });

  it('follows a set another file declares', () => {
    const out = bind(
      "import { page } from '#web/shared/ui';\nfunction Go() { return <Box style={page.root} />; }\n",
    );

    expect(out).toContain('const page$ = useKitStyles(page); return <Box style={page$.root} />;');
  });

  it('follows a set another file declares, read by the names of its parts', () => {
    const out = bind(
      "import { page } from '#web/shared/ui';\nfunction Go() { const { root } = page; return <Box style={root} />; }\n",
    );

    expect(out).toContain('const { root } = page$;');
  });

  it('follows a recipe the kit exports', () => {
    const out = bind(
      "import { Box, listRowVariants } from '@kromatv/ui/kit';\nfunction Go() { return <Box style={listRowVariants().root} />; }\n",
    );

    expect(out).toContain('const listRowVariants$ = useKitSv(listRowVariants);');
  });

  it('imports the hook of the kit itself from its core', () => {
    const out = bind(
      "import { styles } from '#ui/core';\nconst s = styles({ a: {} });\nfunction Go() { return s.a; }\n",
      join(repoRoot, 'packages/ui/src/components/atoms/go.tsx'),
    );

    expect(out).toContain("import { useStyles as useKitStyles } from '#ui/core';");
  });
});

describe('what is left as it is written', () => {
  it.each([
    ['a set bound by hand', 'function Go() { const t = useStyles(s); return t.row; }'],
    ['a set resolved for a scope', 'function Go() { return resolveStyles(s, scope).row; }'],
    ['a read outside any component', 'const row = () => s.row;'],
    ['a read in a plain function', 'function rowOf() { return s.row; }'],
    ['a default of a parameter', 'function Go({ look = s.row }) { return look; }'],
    ['a parameter of the same name', 'function Go({ s }) { return s.row; }'],
    ['a local of the same name', 'function Go() { const s = useThing(); return s.row; }'],
    ['a local function of the same name', 'function Go() { function s() {} return s.row; }'],
    ['a function kept in a list', 'const Rows = [() => s.row];'],
    ['a loop variable of the same name', 'function Go() { for (const s of rows) { s.row; } }'],
    ['a caught error of the same name', 'function Go() { try { a(); } catch (s) { s.row; } }'],
    ['a property of the same name', 'function Go() { return theme.s; }'],
    ['a type', 'function Go(p: typeof s) { return p; }'],
  ])('%s', (_what, source) => {
    expect(bind(`${SET}${source}\n`)).toBeNull();
  });

  it('a file with no style, and one that is not TypeScript', () => {
    expect(bind('export const a = 1;\n')).toBeNull();
    expect(bind(`${SET}function Go() { return s.row; }\n`, 'a.js')).toBeNull();
  });

  it('an import that is no style', () => {
    const source =
      "import { ROW } from '#web/shared/ui';\nimport { gone, useGone } from './gone';\nfunction Go() { return <Box style={[ROW.a, gone.a, useGone()]} />; }\n";

    expect(bind(source)).toBeNull();
  });

  it('a const that shares its shape with a set', () => {
    expect(
      bind('const s = build();\nfunction Go() { return <Box style={s.row} />; }\n'),
    ).toBeNull();
  });
});
