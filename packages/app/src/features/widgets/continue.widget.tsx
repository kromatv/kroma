/** @jsxImportSource @kromatv/widgets */
import { bind, defineWidget, Widget, type WidgetDefinition } from '@kromatv/widgets';
import { type Catalogs, inEveryLanguage } from './gallery-text';

function Empty() {
  return (
    <Widget.Column padding="md" gap="xs">
      <Widget.Mark size={24} />
      <Widget.Spacer />
      <Widget.Title lines={2}>{bind('emptyTitle')}</Widget.Title>
      <Widget.Subtitle lines={3}>{bind('emptyHint')}</Widget.Subtitle>
    </Widget.Column>
  );
}

function EmptyCentered() {
  return (
    <Widget.Column padding="md" gap="md" align="center" justify="center">
      <Widget.Mark size={32} />
      <Widget.Column gap="xs" align="center">
        <Widget.Title lines={1} align="center">
          {bind('emptyTitle')}
        </Widget.Title>
        <Widget.Subtitle lines={2} align="center">
          {bind('emptyHint')}
        </Widget.Subtitle>
      </Widget.Column>
    </Widget.Column>
  );
}

function Caption({ at }: Readonly<{ at: string }>) {
  return (
    <Widget.Column gap="xs">
      <Widget.Title lines={2}>{bind(`${at}title`)}</Widget.Title>
      <Widget.Detail lines={1} color="textMuted">
        {bind(`${at}meta`)}
      </Widget.Detail>
      <Widget.Spacer size="xs" />
      <Widget.Progress value={bind(`${at}progress`)} />
    </Widget.Column>
  );
}

function Card({ at }: Readonly<{ at: string }>) {
  return (
    <Widget.Layer grow radius="md" fill="surface2">
      <Widget.Artwork source={bind(`${at}backdrop`)} scrim />
      <Widget.Column justify="end" padding="md">
        <Caption at={at} />
      </Widget.Column>
    </Widget.Layer>
  );
}

function Small() {
  return (
    <Widget.When test="first" fallback={<Empty />}>
      <Widget.Layer>
        <Widget.Artwork source={bind('first.backdrop')} scrim />
        <Widget.Column justify="between" padding="md">
          <Widget.Row justify="end">
            <Widget.Mark size={16} />
          </Widget.Row>
          <Caption at="first." />
        </Widget.Column>
      </Widget.Layer>
    </Widget.When>
  );
}

function Medium() {
  return (
    <Widget.When test="first" fallback={<EmptyCentered />}>
      <Widget.Row padding="sm" gap="sm">
        <Widget.Each of="items" limit={2}>
          <Widget.Link href={bind('href')}>
            <Card at="" />
          </Widget.Link>
        </Widget.Each>
      </Widget.Row>
    </Widget.When>
  );
}

function Thumbnail() {
  return (
    <Widget.Row gap="sm" align="center">
      <Widget.Layer radius="sm">
        <Widget.Artwork source={bind('backdrop')} width={72} aspect={16 / 9} />
        <Widget.Column justify="end" padding="xs">
          <Widget.Progress value={bind('progress')} />
        </Widget.Column>
      </Widget.Layer>
      <Widget.Column grow>
        <Widget.Subtitle lines={1} color="text">
          {bind('title')}
        </Widget.Subtitle>
        <Widget.Detail lines={1}>{bind('meta')}</Widget.Detail>
      </Widget.Column>
    </Widget.Row>
  );
}

function Bare() {
  return (
    <Widget.Column gap="xs">
      <Widget.Column>
        <Widget.Subtitle lines={1} color="text">
          {bind('title')}
        </Widget.Subtitle>
        <Widget.Detail lines={1}>{bind('meta')}</Widget.Detail>
      </Widget.Column>
      <Widget.Progress value={bind('progress')} />
    </Widget.Column>
  );
}

function Row() {
  return (
    <Widget.Link href={bind('href')}>
      <Widget.When test="backdrop" fallback={<Bare />}>
        <Thumbnail />
      </Widget.When>
    </Widget.Link>
  );
}

function Large() {
  return (
    <Widget.When test="first" fallback={<EmptyCentered />}>
      <Widget.Column padding="md" gap="sm">
        <Widget.Row gap="sm" align="center">
          <Widget.Mark size={16} />
          <Widget.Heading>{bind('heading')}</Widget.Heading>
        </Widget.Row>
        <Widget.Link href={bind('first.href')}>
          <Card at="first." />
        </Widget.Link>
        <Widget.Each of="rest" limit={3}>
          <Row />
        </Widget.Each>
      </Widget.Column>
    </Widget.When>
  );
}

function Rectangular() {
  return (
    <Widget.When
      test="first"
      fallback={
        <Widget.Column justify="center">
          <Widget.Title lines={1}>{bind('emptyTitle')}</Widget.Title>
          <Widget.Detail lines={2}>{bind('emptyHint')}</Widget.Detail>
        </Widget.Column>
      }
    >
      <Widget.Column justify="center" gap="xs">
        <Widget.Heading lines={1}>{bind('heading')}</Widget.Heading>
        <Widget.Title lines={1}>{bind('first.title')}</Widget.Title>
        <Widget.Detail lines={1} color="textMuted">
          {bind('first.meta')}
        </Widget.Detail>
        <Widget.Progress value={bind('first.progress')} />
      </Widget.Column>
    </Widget.When>
  );
}

/** The Continue watching widget: the titles the viewer is in the middle of, on
 * the Home Screen in three sizes and on the Lock Screen in two. Its name and
 * description are read from the catalogs in every language they hold. */
export function continueWidget(catalogs: Catalogs): WidgetDefinition {
  return defineWidget({
    kind: 'continue',
    gallery: {
      name: inEveryLanguage(catalogs, 'widgets.continueName'),
      description: inEveryLanguage(catalogs, 'widgets.continueDescription'),
    },
    families: {
      small: { href: bind('first.href'), background: 'bg', render: Small },
      medium: { background: 'bg', render: Medium },
      large: { background: 'bg', render: Large },
      rectangular: { href: bind('first.href'), render: Rectangular },
      inline: {
        href: bind('first.href'),
        render: () => (
          <Widget.Title lines={1} align="center">
            {bind('inline')}
          </Widget.Title>
        ),
      },
    },
  });
}
