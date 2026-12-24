import { View } from 'react-native';
import { Ground } from '#mobile/lab/ground';
import { Raw } from '#mobile/lab/raw';
import { Touch } from '#mobile/lab/touch';
import { Kit } from '#mobile/lab/kit';
import { Tune } from '#mobile/lab/tune';
import { RawRail } from '#mobile/lab/raw-rail';
import { useLab } from '#mobile/lib/lab';

const SCENES: Record<string, React.ComponentType> = { raw: Raw, rail: RawRail, touch: Touch, kit: Kit, tune: Tune };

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
