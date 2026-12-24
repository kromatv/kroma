import { color, useTheme } from '@kromatv/ui/kit';
import { Stack } from 'expo-router';

export default function AppLayout() {
  const theme = useTheme();
  return (
    <Stack
      screenOptions={{ headerShown: false, contentStyle: { backgroundColor: color('bg', theme) } }}
    >
      <Stack.Screen name="modal" options={{ presentation: 'modal' }} />
      <Stack.Screen
        name="form-large"
        options={{ presentation: 'formSheet', sheetAllowedDetents: [0.5, 1], sheetInitialDetentIndex: 1, sheetGrabberVisible: true }}
      />
      <Stack.Screen
        name="form-half"
        options={{ presentation: 'formSheet', sheetAllowedDetents: [0.5, 1], sheetGrabberVisible: true }}
      />
      <Stack.Screen
        name="form-fit"
        options={{ presentation: 'formSheet', sheetAllowedDetents: 'fitToContents', sheetGrabberVisible: true }}
      />
      <Stack.Screen
        name="form-glass"
        options={{ presentation: 'formSheet', sheetAllowedDetents: 'fitToContents', sheetGrabberVisible: true, contentStyle: { backgroundColor: 'transparent' } }}
      />
    </Stack>
  );
}
