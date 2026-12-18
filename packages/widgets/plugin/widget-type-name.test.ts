import { describe, expect, it } from 'vitest';
import { widgetTypeName } from './widget-type-name.ts';

describe('widgetTypeName', () => {
  it('turns a dashed kind into a type name', () => {
    expect(widgetTypeName('up-next')).toBe('UpNextWidget');
  });

  it('keeps the digits of a kind', () => {
    expect(widgetTypeName('top10')).toBe('Top10Widget');
  });
});
