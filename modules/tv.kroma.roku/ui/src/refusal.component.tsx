import { Text } from '@kromatv/ui/kit';

export function Refusal({ reason }: Readonly<{ reason: string | null | undefined }>) {
  return reason ? (
    <Text variant="meta" color="danger">
      {reason}
    </Text>
  ) : null;
}
