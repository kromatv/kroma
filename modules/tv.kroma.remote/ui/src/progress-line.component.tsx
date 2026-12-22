import { useT } from '@kromatv/module-sdk';
import { Badge, Box, Row, Text } from '@kromatv/ui/kit';
import type { ComponentProps, ReactNode } from 'react';

interface ProgressLineProps {
  tone: ComponentProps<typeof Badge>['tone'];
  label: string;
  address?: string | null;
  children?: ReactNode;
}

export function ProgressLine({ tone, label, address, children }: Readonly<ProgressLineProps>) {
  const t = useT();
  return (
    <Box mt={16}>
      <Row wrap gapX={12} gapY={6}>
        <Badge tone={tone}>{label}</Badge>
        {address ? (
          <Text variant="meta" color="textDim">
            {t('admin.remoteDirectAddress', { address: `https://${address.replace(/:443$/, '')}` })}
          </Text>
        ) : null}
      </Row>
      {children}
    </Box>
  );
}

interface NoteProps {
  alarming?: boolean;
  children: string;
}

export function Note({ alarming, children }: Readonly<NoteProps>) {
  return (
    <Text variant="meta" color={alarming ? 'danger' : 'textDim'} mt={8}>
      {children}
    </Text>
  );
}
