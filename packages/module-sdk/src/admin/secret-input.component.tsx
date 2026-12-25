import { useT } from '@kromatv/ui';
import { Box, Focusable, Text } from '@kromatv/ui/kit';
import { useState } from 'react';
import { SecretField } from './secret-field.component';
import { INLINE_FIELD_WIDTH } from './setting-widths';

// Starts empty, as the server never sends a secret back. Leaving it empty keeps the one saved:
// Clear removes it.
export function SecretInput({
  configured,
  masked,
  onCommit,
}: Readonly<{ configured: boolean; masked: boolean; onCommit: (v: string) => void }>) {
  const t = useT();
  const [v, setV] = useState('');
  const commit = () => {
    if (!v.trim()) {
      return;
    }
    onCommit(v);
    setV('');
  };
  return (
    <Box align="flex-end" gap={6} w={INLINE_FIELD_WIDTH}>
      <Box self="stretch">
        <SecretField
          configured={configured}
          masked={masked}
          value={v}
          onValueChange={setV}
          onBlur={commit}
        />
      </Box>
      <Box row align="center" gap={10}>
        <Text variant="overline" color={configured ? 'success' : 'text/30'}>
          {configured ? t('admin.secretSet') : t('admin.secretUnset')}
        </Text>
        {configured ? (
          // Not a pressable Text: react-native-web wires that to a click only, and Enter would do
          // nothing.
          <Focusable
            label={t('admin.secretClear')}
            onPress={() => {
              setV('');
              onCommit('');
            }}
          >
            <Text variant="overline" color="text/40">
              {t('admin.secretClear')}
            </Text>
          </Focusable>
        ) : null}
      </Box>
    </Box>
  );
}
