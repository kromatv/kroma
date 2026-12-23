import { Badge } from '@kromatv/ui/kit/atoms/badge';
import { Box, Column, Row } from '@kromatv/ui/kit/atoms/box';
import { Button } from '@kromatv/ui/kit/atoms/button';
import { Divider } from '@kromatv/ui/kit/atoms/divider';
import { Icon } from '@kromatv/ui/kit/atoms/icon';
import { Text } from '@kromatv/ui/kit/atoms/text';
import type { ModuleEntry } from '#site/catalog';
import { ModuleChecksum } from '#site/components/module-checksum.component';
import { ModuleDownload } from '#site/components/module-download.component';
import { ModuleIcon } from '#site/components/module-icon.component';
import { download } from '#site/lib/artifacts';
import { type Requirement, requirementsOf } from '#site/lib/deps';

interface Props {
  module: ModuleEntry;
}

function RequirementPill({ icon, label }: Readonly<Omit<Requirement, 'id'>>) {
  return (
    <Row gap={6} px={10} py={4} radius="pill" bg="surface2" border="border" shrink={1} minW={0}>
      <Icon name={icon} size={13} color="textDim" />
      <Box shrink={1} minW={0}>
        <Text color="textMuted" variant="meta" lines={1}>
          {label}
        </Text>
      </Box>
    </Row>
  );
}

function Requirements({ module }: Readonly<Props>) {
  const requirements = requirementsOf(module);
  if (requirements.length === 0) {
    return null;
  }
  return (
    <Row gap={8} wrap align="center">
      <Text color="textDim" variant="overline">
        Requires
      </Text>
      {requirements.map(({ id, icon, label }) => (
        <RequirementPill key={id} icon={icon} label={label} />
      ))}
    </Row>
  );
}

function Badges({ module: m }: Readonly<Props>) {
  return (
    <Row gap={6} shrink={1} minW={0} wrap>
      <Badge tone="neutral">v{m.version}</Badge>
      {m.library ? <Badge tone="info">Library</Badge> : null}
      {m.contributes?.map(({ point, id }) => (
        <Badge key={`${point}:${id ?? ''}`} tone="success">
          {point.split('/').pop()}
        </Badge>
      ))}
    </Row>
  );
}

function Name({ module: m }: Readonly<Props>) {
  return (
    <Column gap={4} grow={1} shrink={1} basis={220} minW={0}>
      <Row gap={8} align="baseline" wrap>
        <Box grow={1} shrink={1} basis={180} minW={0}>
          <Text variant="title" lines={2}>
            {m.name}
          </Text>
        </Box>
        <Badges module={m} />
      </Row>
      <Text color="textDim" variant="meta" font="mono" lines={1}>
        {m.id}
      </Text>
      {m.description ? (
        <Text color="textMuted" variant="meta" lines={2}>
          {m.description}
        </Text>
      ) : null}
    </Column>
  );
}

function Footer({ id, sha256 }: Readonly<{ id: string; sha256: string | null }>) {
  return (
    <Row gap={8} mt="auto">
      {sha256 ? <ModuleChecksum sha256={sha256} /> : null}
      <Box shrink={0} ms="auto">
        <Button
          variant="ghost"
          size="sm"
          iconRight="chevron-right"
          label="Details"
          href={`/module/${id}`}
          role="link"
        />
      </Box>
    </Row>
  );
}

export function ModuleCard({ module: m }: Readonly<Props>) {
  const file = download(m);
  return (
    <Box
      bg="surface1"
      border="border"
      radius="xl"
      shadow="card"
      p={22}
      gap={16}
      grow={1}
      shrink={1}
      basis={360}
      maxW={520}
    >
      <Row gap={16} align="center" wrap>
        <ModuleIcon src={m.icon} size={60} />
        <Name module={m} />
        {file ? <ModuleDownload file={file} /> : null}
      </Row>

      <Divider />
      <Requirements module={m} />
      <Footer id={m.id} sha256={file?.sha256 ?? null} />
    </Box>
  );
}
