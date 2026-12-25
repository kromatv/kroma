import { useT } from '@kromatv/module-sdk';
import { Box, Button, Icon, Row, ScrollArea, Surface, styles, Text } from '@kromatv/ui/kit';
import type { OrganizeMove, OrganizePlan } from './api.gen';

const MOVES_SHOWN = 200;

const s = styles({
  move: { gap: 4, '@md': { row: true, align: 'center', gap: 8 } },
  path: { minW: 0, '@md': { flex: true } },
  rule: { borderBottomWidth: 1, borderBottomColor: 'tint/4' },
});

interface RenamePlanProps {
  plan: OrganizePlan;
  busy: boolean;
  onApply: () => void;
}

export function RenamePlan({ plan, busy, onApply }: Readonly<RenamePlanProps>) {
  const t = useT();
  const { moves, matching, totalFiles } = plan;
  return (
    <Surface elevated border="border" pad="none" p={16}>
      <Text variant="meta" color="textMuted" mb={12}>
        {t('naming.planSummary', {
          moves: String(moves.length),
          matching: String(matching),
          total: String(totalFiles),
        })}
      </Text>
      {moves.length > 0 ? (
        <Moves moves={moves} busy={busy} onApply={onApply} />
      ) : (
        <Box py={16}>
          <Text variant="meta" color="success" textAlign="center">
            {t('naming.allMatch')}
          </Text>
        </Box>
      )}
    </Surface>
  );
}

interface MovesProps {
  moves: readonly OrganizeMove[];
  busy: boolean;
  onApply: () => void;
}

function Moves({ moves, busy, onApply }: Readonly<MovesProps>) {
  const t = useT();
  const shown = moves.slice(0, MOVES_SHOWN);
  const last = shown.at(-1);
  return (
    <>
      <ScrollArea maxH={320} radius="xl" border="tint/7" bg="bg">
        {shown.map((move) => (
          <MoveRow key={move.from} move={move} last={move === last} />
        ))}
      </ScrollArea>
      <Row mt={16}>
        <Button
          variant="primary"
          size="sm"
          label={t('naming.apply', { n: String(moves.length) })}
          onPress={onApply}
          disabled={busy}
        />
      </Row>
    </>
  );
}

function MoveRow({ move, last }: Readonly<{ move: OrganizeMove; last: boolean }>) {
  return (
    <Box px={12} py={8} style={[s.move, last ? null : s.rule]}>
      <Text variant="meta" font="mono" color="textDim" lines={3} style={s.path}>
        {move.from}
      </Text>
      <Row gap={8} style={s.path}>
        <Icon name="arrow-right" size={13} thickness={2} color="glyphDim" />
        <Text variant="meta" font="mono" color="info" lines={3} shrink={1} minW={0}>
          {move.to}
        </Text>
      </Row>
    </Box>
  );
}
