import type { ConfigPlugin } from 'expo/config-plugins';
import { createRunOncePlugin, withPodfileProperties } from 'expo/config-plugins';

const PROPERTY = 'expo.camera.barcode-scanner-enabled';

/** Leaves ZXing out of the iPhone app, which reads QR codes with the system,
 *  see docs/reference/iphone-app-size.md. Android's scanner has the same switch
 *  and stays on: without it nothing reads a QR code there. */
const withQrOnlyScanner: ConfigPlugin = (config) =>
  withPodfileProperties(config, (cfg) => {
    cfg.modResults[PROPERTY] = 'false';
    return cfg;
  });

export default createRunOncePlugin(withQrOnlyScanner, 'with-qr-only-scanner', '1.0.0');
