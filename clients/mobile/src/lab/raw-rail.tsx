import { GlassView } from 'expo-glass-effect';
import { StyleSheet, Text, View } from 'react-native';

const LETTERS = ['#', ...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'];
const ROW = 21;
const WIDE = 32;
const PAD = 4;

type Glass = 'regular' | 'clear';
interface Look {
  bar: [Glass, string | undefined];
  lens: [Glass, string | undefined] | null;
  span: [number, number];
  ink: string;
  bubble: [Glass, string | undefined] | null;
}
const DARK = (a: number) => `rgba(18, 18, 22, ${a})`;
const AMBER = (a: number) => `rgba(244, 182, 66, ${a})`;
const INK = '#0A0A0C';

const LOOKS: Look[] = [
  { bar: ['regular', DARK(0.55)], lens: null, span: [6, 6], ink: INK, bubble: null },
  { bar: ['regular', DARK(0.25)], lens: ['regular', AMBER(1)], span: [6, 6], ink: INK, bubble: ['regular', AMBER(1)] },
  { bar: ['regular', DARK(0.25)], lens: ['regular', AMBER(0.7)], span: [6, 9], ink: INK, bubble: ['regular', AMBER(0.7)] },
  { bar: ['regular', DARK(0.25)], lens: ['clear', AMBER(0.7)], span: [6, 9], ink: INK, bubble: ['clear', AMBER(0.7)] },
  { bar: ['regular', DARK(0.25)], lens: ['clear', AMBER(0.35)], span: [6, 9], ink: '#fff', bubble: ['clear', AMBER(0.35)] },
  { bar: ['regular', DARK(0.25)], lens: ['regular', AMBER(0.35)], span: [6, 6], ink: '#F4B642', bubble: ['regular', DARK(0.25)] },
];

function Glassy({ look, style }: { look: [Glass, string | undefined] | null; style: object }) {
  if (!look) {
    return <View style={[style, { backgroundColor: AMBER(1) }]} />;
  }
  return <GlassView glassEffectStyle={look[0]} tintColor={look[1]} colorScheme="dark" style={style} />;
}

function Rail({ look }: { look: Look }) {
  const [from, to] = look.span;
  const tall = (to - from + 1) * ROW;
  const wide = Math.min(WIDE, Math.max(tall, 21));
  return (
    <View style={{ width: WIDE + PAD * 2, height: LETTERS.length * ROW + PAD * 2 }}>
      <Glassy look={look.bar} style={[StyleSheet.absoluteFill, { borderRadius: 40 }]} />
      <Glassy
        look={look.lens}
        style={{ position: 'absolute', left: PAD + (WIDE - wide) / 2, top: PAD + from * ROW, width: wide, height: tall, borderRadius: 20 }}
      />
      <View style={{ padding: PAD }}>
        {LETTERS.map((letter, n) => (
          <View key={letter} style={{ height: ROW, width: WIDE, alignItems: 'center', justifyContent: 'center' }}>
            <Text style={{ fontSize: 12, fontWeight: '600', color: n >= from && n <= to ? look.ink : '#F5F5F2' }}>{letter}</Text>
          </View>
        ))}
      </View>
      <View style={{ position: 'absolute', top: 620, left: -10, width: 60, height: 60, alignItems: 'center', justifyContent: 'center' }}>
        <Glassy look={look.bubble} style={[StyleSheet.absoluteFill, { borderRadius: 18 }]} />
        <Text style={{ fontSize: 24, fontWeight: '700', color: look.ink }}>F</Text>
      </View>
    </View>
  );
}

export function RawRail() {
  return (
    <View style={{ flexDirection: 'row', paddingTop: 30, paddingHorizontal: 16, justifyContent: 'space-between' }}>
      {LOOKS.map((look, n) => (
        <Rail key={n} look={look} />
      ))}
    </View>
  );
}
