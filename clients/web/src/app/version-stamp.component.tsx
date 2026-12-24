import type { MessageKey } from '@kromatv/i18n';
import { useT } from '@kromatv/ui';
import {
  Box,
  type CopyState,
  Focusable,
  Icon,
  type IconName,
  Row,
  styles,
  sv,
  Text,
  useStyles,
} from '@kromatv/ui/kit';
import { useQuery } from '@tanstack/react-query';
import { useVersionCopy } from '#web/app/use-version-copy.hook';
import {
  type StampLine,
  serverStamp,
  stampLines,
  type VersionStamp as Stamp,
  versionReport,
} from '#web/shared/lib/device/version-stamp';
import { useWebRuntime } from '#web/shared/lib/providers/web-runtime';

const sDefinition = styles({
  tabular: { fontVariant: ['tabular-nums'] },
});

const triggerStyle = sv({
  base: {
    row: true,
    align: 'center',
    gap: 6,
    px: 6,
    py: 4,
    radius: 'sm',
    _hover: { bg: 'tint/4' },
    _focus: { bg: 'tint/4' },
    _press: { bg: 'tint/6' },
  },
});

const COPY: Record<CopyState, { icon: IconName; says: MessageKey }> = {
  idle: { icon: 'copy', says: 'nav.versionCopy' },
  copied: { icon: 'check', says: 'common.copied' },
  failed: { icon: 'alert-triangle', says: 'nav.versionCopyFailed' },
};

const spoken = ({ side, text }: StampLine) => (side ? `${side} ${text}` : text);

function BuildLine({ line: { side, text } }: Readonly<{ line: StampLine }>) {
  const s = useStyles(sDefinition);
  return (
    <Row gap={8}>
      {side ? (
        <Text variant="meta" color="textDim">
          {side}
        </Text>
      ) : null}
      <Text
        variant="meta"
        color="textDim"
        lines={1}
        flex
        textAlign={side ? 'end' : undefined}
        style={s.tabular}
      >
        {text}
      </Text>
    </Row>
  );
}

function CopyMark({ state, engaged }: Readonly<{ state: CopyState; engaged: boolean }>) {
  return (
    <Box w={12} shrink={0}>
      {engaged || state !== 'idle' ? (
        <Icon name={COPY[state].icon} size={12} color="textDim" />
      ) : null}
    </Box>
  );
}

/** The build `client` is and the server's, on one line when they are the same
 *  build and one line each when they are not. Pressing it copies a report
 *  naming both, for a bug report. */
export function VersionStamp({ client }: Readonly<{ client: Stamp }>) {
  const t = useT();
  const { queries } = useWebRuntime();
  const { data: health } = useQuery(queries.serverQueries.health());
  const server = health ? serverStamp(health) : null;
  const { state, copy } = useVersionCopy(versionReport(client, server));
  const lines = stampLines(client, server, t);
  const action = t(COPY[state].says);
  return (
    <span title={action}>
      <Focusable sv={triggerStyle} label={[...lines.map(spoken), action].join(', ')} onPress={copy}>
        {({ hovered, focused }) => (
          <>
            <Box flex minW={0} gap={2}>
              {lines.map((line) => (
                <BuildLine key={line.side ?? 'both'} line={line} />
              ))}
            </Box>
            <CopyMark state={state} engaged={hovered || focused} />
          </>
        )}
      </Focusable>
    </span>
  );
}
