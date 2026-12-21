import type { ComponentProps } from 'react';
import { Modal as HostModal } from 'react-native';

type ModalProps = Omit<ComponentProps<typeof HostModal>, 'supportedOrientations'>;

const EVERY_SIDE: ComponentProps<typeof HostModal>['supportedOrientations'] = [
  'portrait',
  'portrait-upside-down',
  'landscape-left',
  'landscape-right',
];

/** React Native's `<Modal>`, which turns to every side the screen under it
 *  turns to. React Native's own allows only portrait on an iPhone, and iOS
 *  closes the app when one opens over a screen turned on its side. */
function Modal(props: Readonly<ModalProps>) {
  return <HostModal {...props} supportedOrientations={EVERY_SIDE} />;
}

export type { ModalProps };
export { Modal };
