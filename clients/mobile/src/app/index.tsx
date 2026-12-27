import { useRouter } from 'expo-router';
import { Pressable, Text, View } from 'react-native';

const PAGES = ['vide-avant', 'vide-rebond', 'vide-fixe', 'grille-apres'];

export default function Index() {
  const router = useRouter();
  return (
    <View style={{ flex: 1, justifyContent: 'center', gap: 16 }}>
      {PAGES.map((name) => (
        <Pressable
          key={name}
          accessibilityRole="button"
          accessibilityLabel={name}
          onPress={() => router.push(`/page?name=${name}`)}
          style={{ padding: 16 }}
        >
          <Text style={{ color: 'white', textAlign: 'center' }}>{name}</Text>
        </Pressable>
      ))}
    </View>
  );
}
