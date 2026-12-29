import { describe, expect, it } from 'vitest';
import { rowsFilled } from './rows-filled';

describe('the rows a section is set on', () => {
  it('are one while its tiles do not fill two', () => {
    const rows = rowsFilled(5, 4, 2);

    expect(rows).toBe(1);
  });

  it('are two once there are tiles for both', () => {
    const rows = rowsFilled(8, 4, 2);

    expect(rows).toBe(2);
  });

  it('are never more than the section draws', () => {
    const rows = rowsFilled(40, 4, 2);

    expect(rows).toBe(2);
  });

  it('are one for a section with less than a row', () => {
    const rows = rowsFilled(2, 4, 2);

    expect(rows).toBe(1);
  });
});
