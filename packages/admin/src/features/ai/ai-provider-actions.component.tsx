import { useT } from '@kromatv/ui';
import { Box, Button, Icon, Row, Spacer, Text } from '@kromatv/ui/kit';
import type { Probe } from '#admin/features/ai/ai-provider-spec';
import type { ProviderTools } from '#admin/features/ai/ai-provider-tools.hook';

function ProbeLine({ probe }: Readonly<{ probe: NonNullable<Probe> }>) {
  const tone = probe.ok ? 'success' : 'danger';
  return (
    <Row gap={6} shrink={1} minW={0}>
      <Icon name={probe.ok ? 'check' : 'x'} size={15} thickness={2.4} color={tone} />
      <Box shrink={1} minW={0}>
        <Text variant="meta" color={tone}>
          {probe.text}
        </Text>
      </Box>
    </Row>
  );
}

interface LeadProps {
  tools: ProviderTools;
  isDefault: boolean;
  onSetDefault: () => void;
}

function LeadActions({ tools, isDefault, onSetDefault }: Readonly<LeadProps>) {
  const t = useT();
  return (
    <>
      <Button
        variant="glass"
        size="sm"
        label={tools.busy === 'test' ? t('admin.aiTesting') : t('admin.aiTest')}
        icon="plug-connected"
        onPress={tools.test}
        disabled={tools.busy !== 'idle'}
      />
      {isDefault ? null : (
        <Button
          variant="glass"
          size="sm"
          label={t('admin.aiSetDefault')}
          icon="star"
          onPress={onSetDefault}
        />
      )}
    </>
  );
}

interface CardActionsProps extends LeadProps {
  onRemove: () => void;
}
/** The foot of an open provider card: test it, make it the default, what the
 *  last test said, and remove it. */
export function CardActions({ onRemove, ...lead }: Readonly<CardActionsProps>) {
  const t = useT();
  const { probe } = lead.tools;
  return (
    <Row wrap gap={10} mt={8} mb={20}>
      <LeadActions {...lead} />
      {probe ? <ProbeLine probe={probe} /> : null}
      <Spacer />
      <Button
        variant="dangerGhost"
        size="sm"
        icon="trash"
        label={t('admin.aiRemoveProvider')}
        onPress={onRemove}
      />
    </Row>
  );
}
