// Entry point. `registerRootComponent` is Expo's AppRegistry.registerComponent
// plus the dev-client wiring, and it is what both the tvOS and the Android TV
// hosts boot into.
import { registerRootComponent } from 'expo';
import { App } from './src/app.component';
import { nameDeviceLanguage } from './src/lib/name-device-language';
import { readSchemasPlainly } from './src/lib/plain-schemas';

readSchemasPlainly();
nameDeviceLanguage();

registerRootComponent(App);
