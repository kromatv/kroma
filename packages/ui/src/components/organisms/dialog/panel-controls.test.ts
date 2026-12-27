// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { canFocus, claimsFocus, firstControl } from './panel-controls';

function panelOf(html: string): HTMLElement {
  const panel = document.createElement('div');
  panel.innerHTML = html;
  document.body.append(panel);
  return panel;
}

describe('firstControl', () => {
  it('passes over what is off and what Tab does not stop at', () => {
    const panel = panelOf(`
      <p>Text</p>
      <button disabled>Off</button>
      <div tabindex="0" aria-disabled="true">Off too</div>
      <div tabindex="-1">A box that scrolls</div>
      <a>No address</a>
      <div tabindex="0" aria-disabled="false" id="first">Open</div>
      <button>Next</button>
    `);

    expect(firstControl(panel)?.id).toBe('first');
  });

  it('leaves a close button drawn for the panel to the end', () => {
    const close = '<div data-last-to-focus=""><button id="close">Close</button></div>';

    const beside = panelOf(`${close}<button id="play">Play</button>`);
    const alone = panelOf(`${close}<p>Text</p>`);

    expect(firstControl(beside)?.id).toBe('play');
    expect(firstControl(alone)?.id).toBe('close');
  });

  it('finds none in a panel that only reads', () => {
    const panel = panelOf('<h2>Title</h2><p>Text</p>');

    expect(firstControl(panel)).toBeNull();
  });
});

describe('claimsFocus', () => {
  it('is true of a control and of anything given a tab index', () => {
    const [link, box, plain] = panelOf(
      '<a href="/films">Films</a><div tabindex="-1"></div><div></div>',
    ).children;

    expect([link, box, plain].map((node) => node && claimsFocus(node))).toEqual([
      true,
      true,
      false,
    ]);
  });
});

describe('canFocus', () => {
  it('is false when the page has nothing focused', () => {
    expect(canFocus(null)).toBe(false);
    expect(canFocus(document.body)).toBe(true);
  });
});
