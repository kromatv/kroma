/** @jsxImportSource @kromatv/widgets */
import { describe, expect, it } from 'vitest';
import { bind, Widget } from '../vocabulary/widget';
import { compileBundle, defineWidget } from './define-widget';
import { kromaTokens } from './tokens';

const gallery = { name: { en: 'Continue' }, description: { en: 'Pick up where you left off' } };

function card() {
  return (
    <Widget.Layer fill="surface1">
      <Widget.Artwork source={bind('first.art')} scrim grow />
      <Widget.Column justify="end" padding="md">
        <Widget.Title lines={1}>{bind('first.title')}</Widget.Title>
        <Widget.Progress value={bind('first.progress')} color="accent" />
      </Widget.Column>
    </Widget.Layer>
  );
}

function unknownColour() {
  return (
    <Widget.When test="first">
      <Widget.Column fill="nope" />
    </Widget.When>
  );
}

describe('compileBundle', () => {
  it('turns a widget written in TSX into one template per family', () => {
    const widget = defineWidget({
      kind: 'continue',
      gallery,
      families: { small: { href: bind('first.href'), render: card } },
    });

    const bundle = compileBundle([widget], kromaTokens());

    expect(bundle.widgets[0]?.families.small).toEqual({
      href: { bind: 'first.href' },
      content: {
        type: 'stack',
        axis: 'layer',
        fill: 'surface1',
        children: [
          { type: 'image', fit: 'cover', source: { bind: 'first.art' }, scrim: true, grow: true },
          {
            type: 'stack',
            axis: 'column',
            justify: 'end',
            padding: 'md',
            children: [
              { type: 'text', role: 'title', value: { bind: 'first.title' }, lines: 1 },
              { type: 'progress', value: { bind: 'first.progress' }, color: 'accent' },
            ],
          },
        ],
      },
    });
  });

  it('refuses a template that names a colour the tokens do not define', () => {
    const widget = defineWidget({
      kind: 'continue',
      gallery,
      families: { small: { render: unknownColour } },
    });

    expect(() => compileBundle([widget], kromaTokens())).toThrow('nope');
  });

  it('carries the kit phone ramp as point sizes', () => {
    const tokens = kromaTokens();

    expect(tokens.space.md).toBe(16);
    expect(tokens.type.heading.uppercase).toBe(true);
  });
});
