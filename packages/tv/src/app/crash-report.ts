import type { CrashReport } from '@kromatv/client/diagnostics';
import { crashReport } from '@kromatv/core';
import { tvIdentity } from '#tv/shared/device/api-client';
import { buildInfo } from '#tv/shared/device/client-build';

/** Assemble a [`CrashReport`] from a caught error, reusing the client's build
 * metadata and this device's hardware identity. Carries the stack, the React
 * component stack, and the build/device fields, and nothing that names the user. */
export function buildCrashReport(
  error: unknown,
  componentStack: string | null | undefined,
  platform: string,
  capturedAt: number,
): CrashReport {
  const { message, stack } = error instanceof Error ? error : new Error(String(error));
  const { version, commit } = buildInfo();
  const identity = tvIdentity();
  return crashReport(
    { message, stack: stack ?? message, componentStack },
    {
      platform,
      capturedAt,
      build: { version, commit },
      device: identity ? { model: identity.model, os: identity.os } : null,
    },
  );
}
