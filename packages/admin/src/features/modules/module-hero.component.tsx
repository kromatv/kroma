import type { ModuleAbout } from '@kromatv/client/modules';
import { type ModuleWording, moduleTint, tintRamp } from '@kromatv/core';
import { useT } from '@kromatv/ui';
import { Banner, Icon, Row, Text } from '@kromatv/ui/kit';
import type { ReactNode } from 'react';
import { useIconOf } from '#admin/features/modules/module-icon.component';
import { OFFICIAL_SOURCE, sourceName } from '#admin/features/modules/module-identity';
import type { KnownModule } from '#admin/features/modules/module-relations';

interface HeroProps {
  module: KnownModule;
  words: ModuleWording;
  about: ModuleAbout;
  children?: ReactNode;
}

function Maker({ module, about }: Readonly<Pick<HeroProps, 'module' | 'about'>>) {
  const t = useT();
  const source = module.entry?.source;
  return (
    <Row wrap gapX={10} gapY={4}>
      {about.author ? (
        <Text variant="meta" color="white/84">
          {about.author}
        </Text>
      ) : null}
      {source ? (
        <Row gap={5}>
          <Icon
            name={source === OFFICIAL_SOURCE ? 'rosette-discount-check' : 'world'}
            size={16}
            color="white/84"
          />
          <Text variant="meta" color="white/84">
            {sourceName(t, source)}
          </Text>
        </Row>
      ) : null}
    </Row>
  );
}

/** The head of a module's page, on the colours of its icon: its picture, its
 *  name, what it is for and who made it, and what can be done with it, the
 *  children. */
export function ModuleHero({ module, words, about, children }: Readonly<HeroProps>) {
  const icon = useIconOf(module);
  return (
    <Banner.Root ramp={tintRamp(moduleTint(module.entry?.icon))}>
      <Banner.Media src={icon} />
      <Banner.Title>{words.name}</Banner.Title>
      {words.tagline ? <Banner.Subtitle>{words.tagline}</Banner.Subtitle> : null}
      <Maker module={module} about={about} />
      {children ? <Banner.Actions>{children}</Banner.Actions> : null}
    </Banner.Root>
  );
}
