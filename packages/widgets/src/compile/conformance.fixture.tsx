/** @jsxImportSource @kromatv/widgets */
import { bind, Widget } from '../vocabulary/widget';
import { defineWidget } from './define-widget';

const empty = <Widget.Subtitle align="center">{bind('/empty')}</Widget.Subtitle>;

export const CONFORMANCE_WIDGET = defineWidget({
  kind: 'continue',
  gallery: {
    name: { en: 'Continue', fr: 'Reprendre' },
    description: { en: 'Pick up where you left off', fr: 'Reprenez là où vous en étiez' },
  },
  families: {
    small: {
      href: bind('first.href'),
      background: 'bg',
      render: () => (
        <Widget.Layer>
          <Widget.Artwork source={bind('first.backdrop')} scrim />
          <Widget.Column justify="end" padding="md" gap="xs">
            <Widget.Title lines={2}>{bind('first.title')}</Widget.Title>
            <Widget.Progress value={bind('first.progress')} color="accent" track="wash" />
          </Widget.Column>
        </Widget.Layer>
      ),
    },
    medium: {
      href: 'kroma://home',
      render: () => (
        <Widget.Column fill="surface1" padding="md" gap="sm">
          <Widget.Row align="center" justify="between">
            <Widget.Heading>{bind('label')}</Widget.Heading>
            <Widget.Mark size={16} />
          </Widget.Row>
          <Widget.When test="items" fallback={empty}>
            <Widget.Row gap="sm" grow>
              <Widget.Each of="items" limit={3}>
                <Widget.Link href={bind('href')}>
                  <Widget.Column gap="xs">
                    <Widget.Artwork source={bind('poster')} aspect={2 / 3} radius="sm" />
                    <Widget.Detail lines={1} color="textMuted">
                      {bind('title')}
                    </Widget.Detail>
                  </Widget.Column>
                </Widget.Link>
              </Widget.Each>
            </Widget.Row>
          </Widget.When>
          <Widget.Spacer size="xs" />
        </Widget.Column>
      ),
    },
    rectangular: {
      href: bind('first.href'),
      render: () => (
        <Widget.Column>
          <Widget.Title lines={1}>{bind('first.title')}</Widget.Title>
          <Widget.Progress value={bind('first.progress')} />
        </Widget.Column>
      ),
    },
    circular: { render: () => <Widget.Mark size={24} /> },
    inline: { render: () => <Widget.Detail>{bind('first.title')}</Widget.Detail> },
  },
});
