import { Image, StyleSheet, Text, View } from 'react-native';

const PICTURES = [
  require('./menu-spring.webp'),
  require('./menu-sprite-fright.webp'),
  require('./menu-cosmos-laundromat.webp'),
  require('./menu-wing-it.webp'),
];
const TITLES = ['Dune : Deuxième partie', 'Conan le barbare', "L'Âge de glace", 'Rubber', 'Furiosa'];

export function Ground({ kind }: { kind: string }) {
  if (kind.startsWith('picture')) {
    return (
      <View style={StyleSheet.absoluteFill}>
        {[0, 1, 2, 3].map((n) => (
          <Image key={n} source={PICTURES[n]} style={{ width: '100%', height: 220 }} resizeMode="cover" />
        ))}
      </View>
    );
  }
  const white = kind.startsWith('white');
  const ink = white ? '#111' : '#fff';
  return (
    <View style={[StyleSheet.absoluteFill, { backgroundColor: white ? '#fff' : '#0A0A0C' }]}>
      {Array.from({ length: 11 }, (_, n) => (
        <View key={n} style={{ flexDirection: 'row', alignItems: 'center', gap: 14, height: 80, paddingHorizontal: 16 }}>
          <Image source={PICTURES[n % 4]} style={{ width: 122, height: 68, borderRadius: 10 }} />
          <Text style={{ color: ink, fontSize: 16, fontWeight: '600', flex: 1 }}>{TITLES[n % 5]}</Text>
          <View style={{ width: 34, height: 34, borderRadius: 17, borderWidth: 2, borderColor: ink }} />
        </View>
      ))}
    </View>
  );
}
