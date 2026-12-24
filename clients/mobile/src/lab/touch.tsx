import { NavPill } from '@kromatv/ui/kit';
import { GlassView } from 'expo-glass-effect';
import { useState } from 'react';
import { View } from 'react-native';

const TABS = ['home', 'search', 'movie', 'device-tv', 'bookmark', 'user-circle'] as const;

function Bar({ upright = false }: { upright?: boolean }) {
  const [on, setOn] = useState<string>('search');
  return (
    <NavPill.Root size="sm" tone="neutral" labels="none" orientation={upright ? 'vertical' : 'horizontal'}>
      {TABS.map((tab) => (
        <NavPill.Item key={tab} icon={tab} label={tab} active={tab === on} onPress={() => setOn(tab)} />
      ))}
    </NavPill.Root>
  );
}

export function Touch() {
  return (
    <View style={{ paddingTop: 200, paddingHorizontal: 12, gap: 60 }}>
      <Bar />
      <GlassView isInteractive glassEffectStyle="clear" tintColor="rgba(18,18,22,0.55)" colorScheme="dark" style={{ borderRadius: 40 }}>
        <Bar />
      </GlassView>
    </View>
  );
}
