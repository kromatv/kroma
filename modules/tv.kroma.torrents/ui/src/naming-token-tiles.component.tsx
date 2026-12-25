import { useT } from '@kromatv/module-sdk';
import { Focusable, Grid, Section, sv, Text, useBreakpoint } from '@kromatv/ui/kit';
import type { NamingTokenGroup } from './naming-token-catalog';

const tile = sv({
  base: {
    w: '100%',
    radius: 'sm',
    border: 'tint/10',
    bg: 'tint/3',
    px: 10,
    py: 6,
    ':hover': { border: 'accent/50', bg: 'tint/6' },
  },
  variants: {
    kind: { preset: { px: 12, py: 8 }, token: {} },
  },
  defaults: { kind: 'token' },
});

export function PresetTiles({
  presets,
  onPick,
}: Readonly<{ presets: readonly string[]; onPick: (preset: string) => void }>) {
  const t = useT();
  return (
    <Section.Root gap={6}>
      <Section.Header>
        <Section.Title>{t('naming.grpPresets')}</Section.Title>
      </Section.Header>
      {presets.map((preset) => (
        <Focusable
          key={preset}
          sv={tile}
          vars={{ kind: 'preset' }}
          label={preset}
          onPress={() => onPick(preset)}
        >
          <Text variant="meta" font="mono" color="info">
            {preset}
          </Text>
        </Focusable>
      ))}
    </Section.Root>
  );
}

interface TokenTilesProps {
  group: NamingTokenGroup;
  separator: string;
  onPick: (token: string) => void;
}

export function TokenTiles({ group, separator, onPick }: Readonly<TokenTilesProps>) {
  const t = useT();
  const columns = useBreakpoint() === 'base' ? 2 : 3;
  return (
    <Section.Root gap={6}>
      <Section.Header>
        <Section.Title>{t(group.titleKey)}</Section.Title>
      </Section.Header>
      <Grid columns={columns} gap={6}>
        {group.tokens.map(({ token, example }) => (
          <Focusable key={token} sv={tile} label={token} onPress={() => onPick(token)}>
            <Text variant="meta" font="mono" color="text/80" lines={1}>
              {token}
            </Text>
            <Text variant="meta" color="textDim" lines={1}>
              {example.replaceAll(' ', separator)}
            </Text>
          </Focusable>
        ))}
      </Grid>
    </Section.Root>
  );
}
