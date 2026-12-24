import { Icon, type IconName } from '@kromatv/ui/kit';
import { GlassContainer, GlassView } from 'expo-glass-effect';
import { StyleSheet, Text, View } from 'react-native';

const ICONS: IconName[] = ['home', 'search', 'movie', 'device-tv', 'bookmark', 'user-circle'];
const H = 56;
const W = 370;
const PAD = 6;
const CELL = (W - PAD * 2) / 6;

type Glass = 'regular' | 'clear';
export interface Look {
  name: string;
  bar: [Glass, string | undefined];
  lens: [Glass, string | undefined] | null;
  place: 'under' | 'over' | 'nested' | 'container';
  grow?: number;
}

const DARK = (alpha: number) => `rgba(18, 18, 22, ${alpha})`;
const WHITE = (alpha: number) => `rgba(255, 255, 255, ${alpha})`;

export const LOOKS: Look[] = [
  { name: 'now', bar: ['regular', DARK(0.55)], lens: null, place: 'under' },
  { name: 'reg.55 / reg w.12', bar: ['regular', DARK(0.55)], lens: ['regular', WHITE(0.12)], place: 'under' },
  { name: 'reg.25 / reg w.12', bar: ['regular', DARK(0.25)], lens: ['regular', WHITE(0.12)], place: 'under' },
  { name: 'reg.25 / clear', bar: ['regular', DARK(0.25)], lens: ['clear', undefined], place: 'under' },
  { name: 'reg.25 / clear w.12', bar: ['regular', DARK(0.25)], lens: ['clear', WHITE(0.12)], place: 'under' },
  { name: 'reg.25 / clear over', bar: ['regular', DARK(0.25)], lens: ['clear', undefined], place: 'over' },
  { name: 'reg.25 / clear over grown', bar: ['regular', DARK(0.25)], lens: ['clear', undefined], place: 'over', grow: 9 },
  { name: 'reg none / clear w.12', bar: ['regular', undefined], lens: ['clear', WHITE(0.12)], place: 'under' },
  { name: 'nested reg.25 / clear w.12', bar: ['regular', DARK(0.25)], lens: ['clear', WHITE(0.12)], place: 'nested' },
  { name: 'clear.35 / reg w.12', bar: ['clear', DARK(0.35)], lens: ['regular', WHITE(0.12)], place: 'under' },
  { name: 'container', bar: ['regular', DARK(0.25)], lens: ['clear', WHITE(0.12)], place: 'container' },
];

function Lens({ look }: { look: Look }) {
  const grow = look.grow ?? 0;
  const box = {
    position: 'absolute' as const,
    left: PAD + CELL - grow,
    top: PAD - grow,
    width: CELL + grow * 2,
    height: H - PAD * 2 + grow * 2,
    borderRadius: 40,
    pointerEvents: 'none' as const,
  };
  if (!look.lens) {
    return <View style={[box, { backgroundColor: WHITE(0.12) }]} />;
  }
  return <GlassView glassEffectStyle={look.lens[0]} tintColor={look.lens[1]} colorScheme="dark" style={box} />;
}

function Items() {
  return (
    <View style={{ flexDirection: 'row', padding: PAD, height: H }}>
      {ICONS.map((name, n) => (
        <View key={name} style={{ width: CELL, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name={name} size={24} thickness={1.8} color={n === 1 ? '#F4B642' : '#F5F5F2'} />
        </View>
      ))}
    </View>
  );
}

function Pill({ look }: { look: Look }) {
  const bar = (children: React.ReactNode, style = {}) => (
    <GlassView
      glassEffectStyle={look.bar[0]}
      tintColor={look.bar[1]}
      colorScheme="dark"
      style={[{ borderRadius: 40 }, style]}
    >
      {children}
    </GlassView>
  );
  if (look.place === 'nested') {
    return (
      <View style={{ width: W, height: H }}>
        {bar(
          <>
            <Lens look={look} />
            <Items />
          </>,
          { width: W, height: H },
        )}
      </View>
    );
  }
  if (look.place === 'container') {
    return (
      <View style={{ width: W, height: H }}>
        <GlassContainer spacing={0} style={StyleSheet.absoluteFill}>
          {bar(null, StyleSheet.absoluteFill)}
          <Lens look={look} />
        </GlassContainer>
        <Items />
      </View>
    );
  }
  return (
    <View style={{ width: W, height: H }}>
      {bar(null, StyleSheet.absoluteFill)}
      {look.place === 'under' ? <Lens look={look} /> : null}
      <Items />
      {look.place === 'over' ? <Lens look={look} /> : null}
    </View>
  );
}

export function Raw() {
  return (
    <View style={{ paddingTop: 20, gap: 14, alignItems: 'center' }}>
      {LOOKS.map((look, n) => (
        <View key={look.name}>
          <Pill look={look} />
          <Text style={{ position: 'absolute', left: 4, top: -11, fontSize: 9, color: '#0f0', fontWeight: '700' }}>
            {n} {look.name}
          </Text>
        </View>
      ))}
    </View>
  );
}
