import { Text } from '@kromatv/ui/kit';
import { useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import type { BottomSheetFlatListMethods } from '@gorhom/bottom-sheet';
import { FormSheet } from 'react-native-screens/experimental';
import { PhoneSheet as Drawer } from '#mobile/components/ui/phone-sheet.component.tsx';
import { SheetFrameContext } from '#mobile/components/ui/sheet';
import { LabPage, SheetRows } from '#mobile/components/lab-page.component';
import {
  SheetBody,
  SheetFlatList,
  type SheetHandle,
  SheetHeader,
  SheetModal,
  SheetTextInput,
  SheetTitle,
} from '#mobile/components/ui';
import { useLab } from '#mobile/lib/lab';

const LANGUAGES = Array.from({ length: 60 }, (_, index) => `Language ${index + 1}`);

export default function One() {
  const router = useRouter();
  const [, action = ''] = useLab().split(':');
  const drawer = useRef<SheetHandle>(null);
  const raised = useRef(false);
  const list = useRef<BottomSheetFlatListMethods>(null);
  const [glass, setGlass] = useState(false);
  const fit = useRef<SheetHandle>(null);
  const share = useRef<SheetHandle>(null);
  const typed = useRef<SheetHandle>(null);
  useEffect(() => {
    if (action.startsWith('go-')) router.push(`/${action.slice(3)}` as never);
    if (action === 'back') router.back();
    if (action === 'drawer') {
      raised.current = true;
      drawer.current?.present();
    }
    if (action === 'glass') setGlass(true);
    if (action === 'typed-end') list.current?.getScrollResponder()?.scrollToEnd({ animated: false });
    if (action === 'fit') fit.current?.present();
    if (action === 'share') share.current?.present();
    if (action === 'typed') typed.current?.present();
    if (action === 'swap') fit.current?.dismiss(() => share.current?.present());
    if (action === 'idle') {
      if (raised.current) drawer.current?.dismiss();
      raised.current = false;
      setGlass(false);
      fit.current?.dismiss();
      share.current?.dismiss();
      typed.current?.dismiss();
    }
  }, [action, router]);
  return (
    <>
      <LabPage seed="kroma-still-4" name="The first page" />
      <Drawer ref={drawer} title="More">
        <SheetFrameContext value="drawer">
          <SheetBody>
            <SheetTitle>More</SheetTitle>
            <SheetRows bare />
          </SheetBody>
        </SheetFrameContext>
      </Drawer>
      <SheetModal ref={fit} title="More">
        <SheetBody>
          <SheetTitle>More</SheetTitle>
          <SheetRows bare />
        </SheetBody>
      </SheetModal>
      {[share, typed].map((ref, index) => (
        <SheetModal key={String(index)} ref={ref} title="Language" share={index ? '85%' : '70%'} keyboard="extend">
          <SheetHeader style={{ paddingHorizontal: 18, paddingTop: 8 }}>
            <SheetTitle>Language</SheetTitle>
            {index ? (
              <SheetTextInput autoFocus placeholder="Search" style={{ height: 44, color: '#888', backgroundColor: '#8883', borderRadius: 10, paddingHorizontal: 12 }} />
            ) : null}
          </SheetHeader>
          <SheetFlatList
            ref={index ? list : undefined}
            style={{ flex: 1 }}
            data={LANGUAGES}
            keyExtractor={(name) => name}
            renderItem={({ item }) => <Text style={{ padding: 18 }}>{item}</Text>}
          />
        </SheetModal>
      ))}
      <FormSheet isOpen={glass} detents="fitToContents" prefersGrabberVisible>
        <SheetFrameContext value="system">
          {glass ? (
            <SheetBody>
              <SheetTitle>More</SheetTitle>
              <SheetRows bare />
            </SheetBody>
          ) : null}
        </SheetFrameContext>
      </FormSheet>
    </>
  );
}
