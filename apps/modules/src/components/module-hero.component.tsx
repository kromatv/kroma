import { Badge } from '@kromatv/ui/kit/atoms/badge';
import { Box, Column, Row } from '@kromatv/ui/kit/atoms/box';
import { Icon } from '@kromatv/ui/kit/atoms/icon';
import { Text } from '@kromatv/ui/kit/atoms/text';
import { CopyButton } from '@kromatv/ui/kit/molecules/copy-button';
import type { ModuleEntry } from '#site/catalog';
import { ModuleChecksum } from '#site/components/module-checksum.component';
import { ModuleDownload } from '#site/components/module-download.component';
import { ModuleIcon } from '#site/components/module-icon.component';
import { download } from '#site/lib/artifacts';
import { requirementsOf } from '#site/lib/deps';

export interface ModuleHeroProps {
  module: ModuleEntry;
}

function Name({ module: m }: Readonly<ModuleHeroProps>) {
  return (
    <Row gap={10} align="baseline" wrap>
      <Text variant="h1">{m.name}</Text>
      <Badge tone="neutral">v{m.version}</Badge>
      {m.library ? <Badge tone="info">Library</Badge> : null}
    </Row>
  );
}

function Id({ id }: Readonly<{ id: string }>) {
  return (
    <Row gap={8}>
      <Box shrink={1} minW={0}>
        <Text color="textDim" font="mono" lines={1}>
          {id}
        </Text>
      </Box>
      <Box shrink={0}>
        <CopyButton value={id} label="Copy id" iconOnly />
      </Box>
    </Row>
  );
}

function Requirements({ module }: Readonly<ModuleHeroProps>) {
  const requirements = requirementsOf(module);
  if (requirements.length === 0) {
    return null;
  }
  return (
    <Row gap={12} wrap align="center">
      {requirements.map(({ id, icon, label }) => (
        <Row gap={6} key={id}>
          <Icon name={icon} size={14} color="textDim" />
          <Text color="textDim" variant="meta">
            {label}
          </Text>
        </Row>
      ))}
    </Row>
  );
}

/** The head of a module's page: what it is, what it needs and where to get it. */
export function ModuleHero({ module: m }: Readonly<ModuleHeroProps>) {
  const file = download(m);
  return (
    <Row gap={24} align="flex-start" wrap>
      <ModuleIcon src={m.icon} size={96} />
      <Column gap={10} grow={1} shrink={1} basis={320} minW={0}>
        <Name module={m} />
        <Id id={m.id} />
        {m.description ? <Text color="textMuted">{m.description}</Text> : null}
        <Requirements module={m} />
        {file?.sha256 ? <ModuleChecksum sha256={file.sha256} /> : null}
      </Column>
      {file ? <ModuleDownload file={file} /> : null}
    </Row>
  );
}
