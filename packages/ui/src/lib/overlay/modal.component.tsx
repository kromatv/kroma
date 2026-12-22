import { type ComponentProps, useEffect, useEffectEvent } from 'react';
import { Modal as HostModal } from 'react-native';
import { holdModalClose } from './modal-escape';

type HostModalProps = ComponentProps<typeof HostModal>;

type ModalProps = Omit<HostModalProps, 'supportedOrientations' | 'onRequestClose'> & {
  /** Asks the modal to close: Back on Android, Escape on a keyboard. Only the
   *  newest open modal is asked. */
  onRequestClose?: () => void;
};

const EVERY_SIDE: HostModalProps['supportedOrientations'] = [
  'portrait',
  'portrait-upside-down',
  'landscape-left',
  'landscape-right',
];

function useEscapeSlot({ visible = true, onRequestClose }: Readonly<ModalProps>): void {
  const close = useEffectEvent(() => onRequestClose?.());
  useEffect(() => (visible ? holdModalClose(() => close()) : undefined), [visible]);
}

/** React Native's `<Modal>`, which turns to every side the screen under it
 *  turns to. React Native's own allows only portrait on an iPhone, and iOS
 *  closes the app when one opens over a screen turned on its side. */
function Modal(props: Readonly<ModalProps>) {
  useEscapeSlot(props);
  return <HostModal {...props} supportedOrientations={EVERY_SIDE} />;
}

export type { ModalProps };
export { Modal };
