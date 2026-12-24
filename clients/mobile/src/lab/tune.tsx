import { Icon } from '@kromatv/ui/kit';
import { GlassView } from 'expo-glass-effect';
import { StyleSheet, Text, View } from 'react-native';
import { useLab } from '#mobile/lib/lab';

type Row = { name: string; bar?: string; lens?: string; look?: 'clear' | 'regular' };

const DARK: Row[] = [
  { name: 'A now', bar: 'rgba(18,18,22,0.55)', lens: 'rgba(255,255,255,0.12)' },
  { name: 'B white 4', bar: 'rgba(18,18,22,0.55)', lens: 'rgba(255,255,255,0.04)' },
  { name: 'C bare', bar: 'rgba(18,18,22,0.55)' },
  { name: 'D dark 30', bar: 'rgba(18,18,22,0.55)', lens: 'rgba(18,18,22,0.3)' },
  { name: 'E dark 50', bar: 'rgba(18,18,22,0.55)', lens: 'rgba(18,18,22,0.5)' },
  { name: 'F bar 65, white 4', bar: 'rgba(18,18,22,0.65)', lens: 'rgba(255,255,255,0.04)' },
  { name: 'G bar 65, dark 30', bar: 'rgba(18,18,22,0.65)', lens: 'rgba(18,18,22,0.3)' },
  { name: 'H bar regular', bar: 'rgba(18,18,22,0.55)', lens: 'rgba(255,255,255,0.04)', look: 'regular' },
];
const LIGHT: Row[] = [
  { name: 'A now', bar: 'rgba(255,254,251,0.55)', lens: 'rgba(20,20,20,0.12)' },
  { name: 'B white', bar: 'rgba(255,255,255,0.55)', lens: 'rgba(20,20,20,0.12)' },
  { name: 'C white 70', bar: 'rgba(255,255,255,0.7)', lens: 'rgba(20,20,20,0.12)' },
  { name: 'D 250', bar: 'rgba(250,250,250,0.55)', lens: 'rgba(20,20,20,0.12)' },
  { name: 'E white, white 30', bar: 'rgba(255,255,255,0.55)', lens: 'rgba(255,255,255,0.3)' },
  { name: 'F white, bare', bar: 'rgba(255,255,255,0.55)' },
  { name: 'G white 70, bare', bar: 'rgba(255,255,255,0.7)' },
  { name: 'H bar regular', bar: 'rgba(255,254,251,0.55)', lens: 'rgba(20,20,20,0.12)', look: 'regular' },
];

function Sample({ row, light }: { row: Row; light: boolean }) {
  const scheme = light ? 'light' : 'dark';
  return (
    <View style={{ height: 80 }}>
      <View style={{ height: 57, width: 370 }}>
        <GlassView
          glassEffectStyle={row.look ?? 'clear'}
          colorScheme={scheme}
          tintColor={row.bar}
          style={[StyleSheet.absoluteFill, { borderRadius: 30 }]}
        />
        {[69, 187, 305].map((left) => (
          <GlassView
            key={left}
            glassEffectStyle="clear"
            colorScheme={scheme}
            tintColor={row.lens}
            style={{ position: 'absolute', left, top: 7, width: 60, height: 43, borderRadius: 22 }}
          />
        ))}
        {(['home', 'search', 'movie', 'device-tv', 'bookmark', 'user-circle'] as const).map((name, n) => (
          <View key={name} style={{ position: 'absolute', left: 28 + n * 59, top: 16 }}>
            <Icon name={name} size={24} color={n % 2 ? 'accentText' : 'text'} />
          </View>
        ))}
      </View>
      <Text style={{ fontSize: 11, fontWeight: '700', color: '#fff', backgroundColor: '#000', alignSelf: 'flex-start' }}>
        {row.name}
      </Text>
    </View>
  );
}

export function Tune() {
  const light = useLab().includes('light');
  return (
    <View style={{ position: 'absolute', left: 16, top: 80 }}>
      {(light ? LIGHT : DARK).map((row) => (
        <Sample key={row.name} row={row} light={light} />
      ))}
    </View>
  );
}
