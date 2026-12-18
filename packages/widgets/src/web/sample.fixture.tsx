/** @jsxImportSource @kromatv/widgets */
import { compileBundle, defineWidget } from '../compile/define-widget';
import { kromaTokens } from '../compile/tokens';
import { bind, Widget } from '../vocabulary/widget';

const sample = defineWidget({
  kind: 'sample',
  gallery: { name: { en: 'Sample' }, description: { en: 'One title on its artwork' } },
  families: {
    small: {
      href: bind('href'),
      background: 'bg',
      render: () => (
        <Widget.Layer>
          <Widget.Artwork source={bind('art')} scrim />
          <Widget.Column justify="end" padding="md" gap="xs">
            <Widget.Title lines={2}>{bind('title')}</Widget.Title>
            <Widget.Progress value={bind('progress')} />
          </Widget.Column>
        </Widget.Layer>
      ),
    },
    medium: {
      render: () => (
        <Widget.Column padding="md" gap="sm">
          <Widget.Each of="rows">
            <Widget.Link href={bind('href')}>
              <Widget.Subtitle>{bind('title')}</Widget.Subtitle>
            </Widget.Link>
          </Widget.Each>
        </Widget.Column>
      ),
    },
    rectangular: {
      background: 'surface1',
      render: () => (
        <Widget.Column fill="surface2">
          <Widget.Title>{bind('title')}</Widget.Title>
          <Widget.Detail>{bind('detail')}</Widget.Detail>
        </Widget.Column>
      ),
    },
  },
});

export const SAMPLE_BUNDLE = compileBundle([sample], kromaTokens());

export const SAMPLE_DATA = {
  href: 'kroma://player/1',
  art: 'a1b2c3.jpg',
  title: 'The Bear',
  detail: 'S2 · E5',
  progress: 0.4,
  rows: [
    { title: 'Severance', href: 'kroma://player/2' },
    { title: 'Shogun', href: 'kroma://player/3' },
  ],
};
