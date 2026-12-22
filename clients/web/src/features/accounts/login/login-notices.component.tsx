import { Box, Callout } from '@kromatv/ui/kit';

interface LoginNoticesProps {
  notice: string | null;
  error: string | null;
}

/** What the screen has to say before anyone presses anything: why they are
 * here again, and what went wrong last time. */
export function LoginNotices({ notice, error }: Readonly<LoginNoticesProps>) {
  if (!(notice || error)) {
    return null;
  }
  return (
    <Box w="100%" gap={10}>
      {notice ? (
        <Callout.Root tone="accent" size="md" icon="info-circle">
          <Callout.Title>{notice}</Callout.Title>
        </Callout.Root>
      ) : null}
      {error ? (
        <Callout.Root tone="danger" size="md" icon="alert-circle">
          <Callout.Title>{error}</Callout.Title>
        </Callout.Root>
      ) : null}
    </Box>
  );
}
