import { describe, expect, it } from 'vitest';
import { rootOnServer } from './root-on-server';

const { applyToEnvironment, transform } = rootOnServer();
const { filter, handler } = Object(transform);

const SCREEN = "export const Route = createFileRoute('/_app/genres/$id')({ component: Genre });";

const on = (consumer: string) => Object(applyToEnvironment).call(null, { config: { consumer } });

describe('rootOnServer', () => {
  it('keeps of a screen its address, and that it has something to load', () => {
    expect(handler(SCREEN)).toBe(
      [
        "import { createFileRoute } from '@tanstack/react-router';",
        "export const Route = createFileRoute('/_app/genres/$id')({ loader: () => null });",
      ].join('\n'),
    );
  });

  it('leaves a file that is no screen as it is', () => {
    expect(handler('export const helper = 1;')).toBeUndefined();
  });

  it('reads the screens, and neither the root nor the rest of the app', () => {
    const { id } = filter;

    expect(id.test('/app/src/routes/_app.genres.$id.tsx')).toBe(true);
    expect(id.test('/app/src/routes/__root.tsx')).toBe(false);
    expect(id.test('/app/src/routes/_app.tsx?tsr-split=component')).toBe(false);
    expect(id.test('/app/src/features/genres/genre.component.tsx')).toBe(false);
  });

  it('runs on the server half alone', () => {
    expect(on('server')).toBe(true);
    expect(on('client')).toBe(false);
  });
});
