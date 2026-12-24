import { usePathname, useRouter } from 'expo-router';
import { Text, View } from 'react-native';

export function LabPage({ name }: Readonly<{ name: string }>) {
  const router = useRouter();
  return (
    <View style={{ flex: 1, gap: 24, alignItems: 'center', justifyContent: 'center', backgroundColor: '#0A0A0C' }}>
      <Text style={{ color: '#F4B642', fontSize: 34 }}>{`page ${name}`}</Text>
      <Text style={{ color: '#fff', fontSize: 18 }}>{usePathname()}</Text>
      <Text
        accessibilityRole="button"
        style={{ color: '#fff', fontSize: 22 }}
        onPress={() => (router.canGoBack() ? router.back() : undefined)}
      >
        {router.canGoBack() ? 'Go back' : 'No way back'}
      </Text>
    </View>
  );
}
