import { Text } from '@kromatv/ui/kit';

export function GateTitle({
  title,
  lead,
  mb,
}: Readonly<{ title: string; lead: string; mb: number }>) {
  return (
    <>
      <Text variant="titleTv" textAlign="center" mb={6}>
        {title}
      </Text>
      <Text variant="leadTv" textAlign="center" mb={mb} color="textDim">
        {lead}
      </Text>
    </>
  );
}
