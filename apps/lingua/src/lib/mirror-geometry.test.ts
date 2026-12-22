import { describe, expect, it } from 'vitest';
import type { FieldBox } from './field-dom';
import { mirrorGeometry } from './mirror-geometry';

const boxOf = (over: Partial<FieldBox> = {}): FieldBox => ({
  top: 10,
  left: 20,
  width: 300,
  height: 40,
  scrollTop: 12,
  padding: { top: 1, right: 2, bottom: 3, left: 4 },
  fontFamily: 'Hanken Grotesk',
  fontSize: 16,
  fontWeight: '500',
  lineHeight: 24,
  letterSpacing: 0.5,
  ...over,
});

describe('mirrorGeometry', () => {
  it('runs 4 pixels past each side of the field, and no further up or down', () => {
    expect(mirrorGeometry(boxOf()).layer).toEqual({ top: 10, left: 16, width: 308, height: 40 });
  });

  it('puts the text back where the field has it, scrolled as far', () => {
    expect(mirrorGeometry(boxOf()).text).toMatchObject({
      paddingTop: 1,
      paddingRight: 6,
      paddingBottom: 3,
      paddingLeft: 8,
      transform: [{ translateY: -12 }],
    });
  });

  it('sets the text and its chips in the type of the field', () => {
    const type = {
      fontFamily: 'Hanken Grotesk',
      fontSize: 16,
      fontWeight: '500',
      lineHeight: 24,
      letterSpacing: 0.5,
    };

    const geometry = mirrorGeometry(boxOf());

    expect(geometry.type).toEqual(type);
    expect(geometry.text).toMatchObject(type);
  });

  it('draws a weight it has no name for as regular', () => {
    const weights = ['100', '900', '450', 'bold'].map(
      (fontWeight) => mirrorGeometry(boxOf({ fontWeight })).type.fontWeight,
    );

    expect(weights).toEqual(['100', '900', '400', '400']);
  });
});
