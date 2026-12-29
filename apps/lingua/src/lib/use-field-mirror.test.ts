// @vitest-environment jsdom
import { renderHook } from '@testing-library/react';
import { expect, it } from 'vitest';
import { useFieldMirror } from './use-field-mirror.hook';

it('measures nothing for a message with no field on the page', () => {
  const { result } = renderHook(() => useFieldMirror('nav.hello', 'nav.hello-variables'));

  expect(result.current).toBeNull();
});
