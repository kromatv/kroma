import { View } from 'react-native';
import { Ground } from '#mobile/lab/ground';
import { Raw } from '#mobile/lab/raw';
import { RawRail } from '#mobile/lab/raw-rail';
import { useLab } from '#mobile/lib/lab';

const SCENES: Record<string, React.ComponentType> = { raw: Raw, rail: RawRail };

export default function Index() {
  const [ground = 'dark', scene = 'raw'] = useLab().split(':');
  const Scene = SCENES[scene] ?? Raw;
  return (
    <View style={{ flex: 1 }}>
      <Ground kind={ground} />
      <Scene />
    </View>
  );
}
