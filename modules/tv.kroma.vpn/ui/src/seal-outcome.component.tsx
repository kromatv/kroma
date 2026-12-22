import { type ModuleTranslate, useT } from '@kromatv/module-sdk';
import { Box, Divider } from '@kromatv/ui/kit';
import type { VpnTestResult } from './api.gen';
import { MetaLine } from './meta-line.component';

function verdict(
  { sealed, proxiedIp, directIp, error }: VpnTestResult,
  t: ModuleTranslate,
): string {
  if (!sealed) {
    return error ?? t('vpn.notSealed');
  }
  const exit = t('vpn.sealed', { ip: proxiedIp ?? '?' });
  return directIp ? `${exit} · ${t('vpn.directIp', { ip: directIp })}` : exit;
}

/** What a seal test found, or why it could not run. */
export function SealOutcome({
  result,
  error,
}: Readonly<{ result: VpnTestResult | undefined; error: string | null }>) {
  const t = useT();
  if (!error && !result) {
    return null;
  }
  return (
    <Box mt={12}>
      <Divider color="tint/6" />
      <Box pt={12}>
        <MetaLine color="dangerHover" text={error} />
        {result && !error ? (
          <MetaLine color={result.sealed ? 'success' : 'accent'} text={verdict(result, t)} />
        ) : null}
      </Box>
    </Box>
  );
}
