import { Column, Row } from '@kromatv/ui/kit/atoms/box';
import { Button } from '@kromatv/ui/kit/atoms/button';
import { Icon } from '@kromatv/ui/kit/atoms/icon';
import { Text } from '@kromatv/ui/kit/atoms/text';
import { Banner } from '@kromatv/ui/kit/molecules/banner';
import { download } from '#site/lib/artifacts';
import type { ListedModule } from '#site/lib/listed-module';

function Maker({ author }: Readonly<{ author: string }>) {
  return (
    <Row gap={5}>
      <Icon name="rosette-discount-check" size={16} color="white/84" />
      <Text variant="meta" color="white/84">
        {author}
      </Text>
    </Row>
  );
}

/** The head of a module's page, on the colours of its icon, with its `.kmod` to
 *  take. */
export function ModuleBanner({ module: m }: Readonly<{ module: ListedModule }>) {
  const file = download(m);
  return (
    <Banner.Root ramp={m.ramp}>
      <Banner.Media src={m.icon} />
      <Banner.Title>{m.name}</Banner.Title>
      {m.tagline ? <Banner.Subtitle>{m.tagline}</Banner.Subtitle> : null}
      {m.author ? <Maker author={m.author} /> : null}
      {file ? (
        <Banner.Actions>
          <Column align="flex-start">
            <Button icon="download" label="Download .kmod" href={file.url} role="link" />
          </Column>
        </Banner.Actions>
      ) : null}
    </Banner.Root>
  );
}
