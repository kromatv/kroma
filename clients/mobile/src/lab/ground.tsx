import { Image, StyleSheet, Text, View } from 'react-native';

const P = [
  require('./poster-big-buck-bunny.webp'),
  require('./poster-caminandes.webp'),
  require('./poster-spring.webp'),
  require('./poster-coffee-run.webp'),
  require('./poster-sprite-fright.webp'),
  require('./poster-wing-it.webp'),
  require('./poster-sintel.webp'),
  require('./poster-elephants-dream.webp'),
  require('./poster-tears-of-steel.webp'),
  require('./poster-charge.webp'),
  require('./poster-cosmos-laundromat.webp'),
];
const TITLES = ['Dune : Deuxième partie', 'Conan le barbare', "L'Âge de glace", 'Rubber', 'Furiosa'];

export function Ground({ kind }: { kind: string }) {
  const white = kind.includes('white') || kind.includes('light');
  const bg = white ? '#fff' : '#0A0A0C';
  const ink = white ? '#111' : '#fff';
  if (kind.startsWith('picture')) {
    return (
      <View style={[StyleSheet.absoluteFill, { backgroundColor: bg, flexDirection: 'row', flexWrap: 'wrap', gap: 8, padding: 12, overflow: 'hidden' }]}>
        {Array.from({ length: 18 }, (_, n) => (
          <Image key={n} source={P[(n * 4) % 11]} style={{ width: 120, height: 180, borderRadius: 10 }} />
        ))}
      </View>
    );
  }
  return (
    <View style={[StyleSheet.absoluteFill, { backgroundColor: bg }]}>
      {Array.from({ length: 11 }, (_, n) => (
        <View key={n} style={{ flexDirection: 'row', alignItems: 'center', gap: 14, height: 80, paddingHorizontal: 16 }}>
          <Image source={P[n]} style={{ width: 122, height: 68, borderRadius: 10 }} />
          <Text style={{ color: ink, fontSize: 16, fontWeight: '600', flex: 1 }}>{TITLES[n % 5]}</Text>
          <View style={{ width: 34, height: 34, borderRadius: 17, borderWidth: 2, borderColor: ink }} />
        </View>
      ))}
    </View>
  );
}
