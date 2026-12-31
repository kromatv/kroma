import { expect, it } from 'vitest';
import { lettersHeld, thingsIn } from './android-things';

const APP = 'tv.app';

it('reads each name of a node once, with its place', () => {
  const source = `<?xml version="1.0"?><hierarchy>
    <android.widget.Button package="tv.app" text="Play" content-desc="Play" bounds="[10,20][110,60]">
      <android.widget.EditText package="tv.app" text="" hint="Search" bounds="[0,-5][40,5]" />
    </android.widget.Button></hierarchy>`;

  expect(thingsIn(source, APP)).toEqual([
    { name: 'Play', place: { x: 10, y: 20, width: 100, height: 40 } },
    { name: 'Search', place: { x: 0, y: -5, width: 40, height: 10 } },
  ]);
});

it('turns what XML hides back into letters', () => {
  const source =
    '<a.B package="tv.app" text="Tom &amp; &#233;va &quot;1&quot;" bounds="[0,0][1,1]" />';

  expect(thingsIn(source, APP).map(({ name }) => name)).toEqual(['Tom & éva "1"']);
});

it('takes no name from an attribute that only ends like one', () => {
  const source = '<a.B package="tv.app" text="" showing-hint="false" bounds="[0,0][1,1]" />';

  expect(thingsIn(source, APP)).toEqual([]);
});

it('gives the whole screen first', () => {
  const source =
    '<hierarchy rotation="0" width="1080" height="2400"><a.B package="tv.app" text="Play" bounds="[0,0][1,1]" />';

  expect(thingsIn(source, APP)[0]).toEqual({
    name: 'KROMA',
    place: { x: 0, y: 0, width: 1080, height: 2400 },
  });
});

it('counts no letters when nothing is being written', () => {
  expect(lettersHeld('<a.B class="android.widget.EditText" focused="false" text="abc" />')).toBe(
    undefined,
  );
});

it('leaves out what the system or another app shows', () => {
  const source = '<a.B package="the.launcher" text="Home" bounds="[0,0][1,1]" />';

  expect(thingsIn(source, APP)).toEqual([]);
});
