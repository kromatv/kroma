import { describe, expect, it } from 'vitest';
import { channelSubs, renderLanding } from './render-landing';

describe('renderLanding', () => {
  it('fills a token from the substitutions', () => {
    expect(renderLanding('Add {{SOURCE_NAME}} to DSM', { SOURCE_NAME: 'KROMA' })).toBe(
      'Add KROMA to DSM',
    );
  });

  it('fills every occurrence, not just the first', () => {
    expect(renderLanding('{{URL}} and {{URL}}', { URL: 'x' })).toBe('x and x');
  });

  it('removes a token it has no value for', () => {
    expect(renderLanding('a{{MISSING}}b', {})).toBe('ab');
  });

  it('renders an empty value as empty', () => {
    expect(renderLanding('KROMA{{CHANNEL_SUFFIX}}', { CHANNEL_SUFFIX: '' })).toBe('KROMA');
  });

  it('leaves braces that are not tokens alone', () => {
    const css = '.a { color: red } {{X}} {{ spaced }} {{}}';
    expect(renderLanding(css, { X: 'ok' })).toBe('.a { color: red } ok {{ spaced }} {{}}');
  });

  it('passes markup through, because some substitutions ARE markup', () => {
    expect(renderLanding('{{HINT}}', { HINT: ', and enable <b>beta packages</b>' })).toContain(
      '<b>',
    );
  });

  it('does not rescan what it just substituted', () => {
    expect(renderLanding('{{A}}', { A: '{{B}}', B: 'nope' })).toBe('{{B}}');
  });

  it('returns a template with no tokens unchanged', () => {
    expect(renderLanding('<html>plain</html>', {})).toBe('<html>plain</html>');
  });
});

describe('channelSubs', () => {
  it('says nothing extra on the stable channel', () => {
    expect(channelSubs(false, 'KROMA')).toEqual({
      CHANNEL_SUFFIX: '',
      SOURCE_NAME: 'KROMA',
      BETA_TRUST_HINT: '',
    });
  });

  it('marks the nightly channel everywhere it appears', () => {
    const nightly = channelSubs(true, 'KROMA');
    expect(nightly.CHANNEL_SUFFIX).toBe(' (nightly)');
    expect(nightly.SOURCE_NAME).toBe('KROMA nightly');
    expect(nightly.BETA_TRUST_HINT).toContain('beta packages');
  });

  it('carries the package’s own display name into the source name', () => {
    expect(channelSubs(false, 'Attic').SOURCE_NAME).toBe('Attic');
    expect(channelSubs(true, 'Attic').SOURCE_NAME).toBe('Attic nightly');
  });

  it('answers the same three fields either way', () => {
    expect(Object.keys(channelSubs(true, 'KROMA')).sort()).toEqual(
      Object.keys(channelSubs(false, 'KROMA')).sort(),
    );
  });

  it('drops into the template without leaving a token behind', () => {
    const template = '<h1>{{SOURCE_NAME}}{{CHANNEL_SUFFIX}}</h1><p>Add it{{BETA_TRUST_HINT}}.</p>';
    for (const beta of [false, true]) {
      const html = renderLanding(template, channelSubs(beta, 'KROMA'));
      expect(html).not.toContain('{{');
    }
  });
});
