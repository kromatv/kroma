import { BottomSheet } from '@expo/ui/community/bottom-sheet';
import { useStyleScope } from '@kromatv/ui/kit';
import { useRouter } from 'expo-router';
import { useEffect, useRef } from 'react';
import { FormSheet } from 'react-native-screens/experimental';
import { LabPage, SheetRows } from '#mobile/components/lab-page.component';
import { SheetBody, type SheetHandle, SheetModal } from '#mobile/components/ui';
import { useLab } from '#mobile/lib/lab';

export default function One() {
  const router = useRouter();
  const [, action = ''] = useLab().split(':');
  const ours = useRef<SheetHandle>(null);
  const scope = useStyleScope();
  useEffect(() => {
    if (action.startsWith('go-')) router.push(`/${action.slice(3)}` as never);
    if (action === 'back') router.back();
    if (action === 'ours') ours.current?.present();
    else ours.current?.dismiss();
  }, [action, router]);
  void scope;
  return (
    <>
      <LabPage seed="kroma-still-4" name="The first page" />
      <SheetModal ref={ours} title="More">
        <SheetBody>
          <SheetRows />
        </SheetBody>
      </SheetModal>
      <FormSheet isOpen={action === 'rns-fit'} detents="fitToContents" prefersGrabberVisible nativeContainerStyle={{ backgroundColor: '#1A1A20' }}>
        <SheetRows />
      </FormSheet>
      <FormSheet isOpen={action === 'rns-glass'} detents="fitToContents" prefersGrabberVisible>
        <SheetRows />
      </FormSheet>
      <FormSheet isOpen={action === 'rns-large'} detents={[0.5, 1]} initialDetentIndex={1} prefersGrabberVisible nativeContainerStyle={{ backgroundColor: '#1A1A20' }}>
        <SheetRows />
      </FormSheet>
      {action === 'expo-fit' ? (
        <BottomSheet index={0} enablePanDownToClose backgroundStyle={{ backgroundColor: '#1A1A20' }}>
          <SheetRows />
        </BottomSheet>
      ) : null}
    </>
  );
}
