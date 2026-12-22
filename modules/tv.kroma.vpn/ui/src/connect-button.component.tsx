import { Button, Row } from '@kromatv/ui/kit';

/** What brings the tunnel up, held until the form is `ready`. */
export function ConnectButton({
  label,
  busy,
  ready,
  onPress,
}: Readonly<{ label: string; busy: boolean; ready: boolean; onPress: () => void }>) {
  return (
    <Row>
      <Button
        variant="primary"
        label={label}
        onPress={onPress}
        loading={busy}
        disabled={!ready || busy}
      />
    </Row>
  );
}
