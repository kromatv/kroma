import { Box, Icon, styles, Text, useStyles } from '@kromatv/ui/kit';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet } from 'react-native';
import { camera } from '#mobile/components/connect/camera';
import { codeFromQr } from '#mobile/components/connect/qr-code';
import { useT } from '#mobile/lib/i18n';
import { radius, spacing, type } from '#mobile/lib/theme';

function useCameraAllowed() {
  const [allowed, setAllowed] = useState(false);

  useEffect(() => {
    let left = false;
    void camera?.Camera.getCameraPermissionsAsync().then(({ granted }) => {
      if (granted && !left) {
        setAllowed(true);
      }
    });
    return () => {
      left = true;
    };
  }, []);

  const ask = async () => {
    const answer = await camera?.Camera.requestCameraPermissionsAsync();
    if (answer?.granted) {
      setAllowed(true);
    }
  };

  return { allowed, ask };
}

/** The camera on the QR a television shows, or the press that turns it on. */
export function Viewfinder({ onCode }: Readonly<{ onCode: (code: string) => void }>) {
  const s = useStyles(sDefinition);
  const { allowed, ask } = useCameraAllowed();

  const read = (payload: string) => {
    const code = codeFromQr(payload);
    if (code) {
      onCode(code);
    }
  };

  return (
    <Box style={s.box}>
      {camera && allowed ? (
        <>
          <camera.CameraView
            style={StyleSheet.absoluteFill}
            facing="back"
            barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
            onBarcodeScanned={({ data }) => read(data)}
          />
          <Box style={s.frame} pointerEvents="none" />
        </>
      ) : (
        <CameraOff onPress={() => void ask()} />
      )}
    </Box>
  );
}

function CameraOff({ onPress }: Readonly<{ onPress: () => void }>) {
  const s = useStyles(sDefinition);
  const t = useT();

  return (
    <Pressable
      onPress={onPress}
      disabled={!camera}
      style={({ pressed }) => [s.off, pressed && s.offPressed]}
    >
      <Icon name="scan" size={34} thickness={1.8} color="accentText" />
      <Text style={s.offLabel}>{t('connect.scanTvQr')}</Text>
    </Pressable>
  );
}

const sDefinition = styles({
  box: {
    flex: true,
    w: 190,
    maxH: 190,
    minH: 72,
    self: 'center',
    bg: 'surface2',
    radius: radius.lg,
    overflow: 'hidden',
  },
  off: { fill: true, center: true, gap: 10, px: spacing.md },
  offPressed: { bg: 'surface3' },
  offLabel: { ...type.caption, color: 'accentText', fontWeight: '700', textAlign: 'center' },
  frame: {
    absolute: true,
    top: 16,
    end: 16,
    bottom: 16,
    start: 16,
    radius: radius.md,
    border: 'accent',
    borderWidth: 2,
  },
});
