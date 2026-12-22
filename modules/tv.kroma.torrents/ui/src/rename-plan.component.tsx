import { useT } from '@kromatv/module-sdk';
import { Box, Button, Icon, Row, Surface, styles, Text, useStyles } from '@kromatv/ui/kit';
import type { CSSProperties } from 'react';
import type { OrganizeMove, OrganizePlan } from './api.gen';

const MOVES_SHOWN = 200;

const LIST: CSSProperties = {
  maxHeight: 320,
  overflowY: 'auto',
  borderRadius: 'var(--radius-xl)',
  border: '1px solid color-mix(in srgb, var(--kroma-tint) 7%, transparent)',
  background: 'var(--kroma-bg)',
};

const PATH: CSSProperties = {
  flex: 1,
  minWidth: 0,
  overflow: 'hidden',
  textOverflow: 'ellipsis',
  whiteSpace: 'nowrap',
  font: 'var(--type-meta)',
  fontFamily: 'var(--font-mono)',
};

const FROM: CSSProperties = { ...PATH, color: 'var(--kroma-text-dim)' };
const TO: CSSProperties = { ...PATH, color: 'var(--kroma-info)' };

const sDefinition = styles({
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
      <div style={LIST}>
        {shown.map((move) => (
          <MoveRow key={move.from} move={move} last={move === last} />
        ))}
      </div>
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
  const s = useStyles(sDefinition);
  return (
    <Row gap={8} px={12} py={8} style={last ? undefined : s.rule}>
      <code title={move.from} style={FROM}>
        {move.from}
      </code>
      <Box shrink={0}>
        <Icon name="arrow-right" size={13} thickness={2} color="glyphDim" />
      </Box>
      <code title={move.to} style={TO}>
        {move.to}
      </code>
    </Row>
  );
}
