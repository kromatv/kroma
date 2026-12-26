import type { ModuleAbout } from '@kromatv/client/modules';
import type { ModuleWording } from '@kromatv/core';
import { useT } from '@kromatv/ui';
import { Box, Ground, Icon, Row, styles, Text, useBreakpoint, Veil } from '@kromatv/ui/kit';
import type { ReactNode } from 'react';
import { ModuleIcon, useIconOf } from '#admin/features/modules/module-icon.component';
import { OFFICIAL_SOURCE, sourceName } from '#admin/features/modules/module-identity';
import type { KnownModule } from '#admin/features/modules/module-relations';
import { rampOf, tintOf } from '#admin/features/modules/module-tint';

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
 *  name, what it is for and who made it, and under them what can be done with
 *  it, the children. */
export function ModuleHero({ module, words, about, children }: Readonly<HeroProps>) {
  const phone = useBreakpoint() === 'base';
  return (
    <Ground tone="dark" style={s.hero}>
      <Veil ramp={rampOf(tintOf(module.entry?.icon))} />
      <Box style={s.content}>
        <ModuleIcon src={useIconOf(module)} size={phone ? 84 : 128} radius="row" />
        <Box style={s.words}>
          <Text variant={phone ? 'subheading' : 'h1'} color="white" accessibilityRole="header">
            {words.name}
          </Text>
          {words.tagline ? (
            <Text variant="body" color="white/84">
              {words.tagline}
            </Text>
          ) : null}
          <Maker module={module} about={about} />
        </Box>
        {children ? <Box style={s.actions}>{children}</Box> : null}
      </Box>
    </Ground>
  );
}

const s = styles({
  hero: { radius: '2xl', overflow: 'hidden' },
  content: { row: true, wrap: true, align: 'center', gap: 16, p: 20, '@md': { gap: 24, p: 28 } },
  words: { grow: 1, shrink: 1, basis: 200, minW: 0, gap: 6 },
  actions: { w: '100%', '@lg': { w: 'auto' } },
});
