import {
  BottomSheetFlatList as ExpoList,
  BottomSheetModal as ExpoSheet,
  BottomSheetTextInput as ExpoInput,
  BottomSheetView as ExpoView,
} from '@expo/ui/community/bottom-sheet';
import { BottomSheetModal, BottomSheetView } from '@gorhom/bottom-sheet';
import { Text, useStyleScope } from '@kromatv/ui/kit';
import { useRouter } from 'expo-router';
import { useEffect, useRef } from 'react';
import { FormSheet } from 'react-native-screens/experimental';
import { LabPage, SheetRows } from '#mobile/components/lab-page.component';
import {
  SheetBody,
  SheetFlatList,
  type SheetHandle,
  SheetHeader,
  SheetModal,
  SheetTextInput,
  SheetTitle,
  sheetChrome,
} from '#mobile/components/ui';
import { useLab } from '#mobile/lib/lab';

const LANGUAGES = Array.from({ length: 60 }, (_, index) => `Language ${index + 1}`);

export default function One() {
  const router = useRouter();
  const [, action = ''] = useLab().split(':');
  const drawer = useRef<BottomSheetModal>(null);
  const fit = useRef<SheetHandle>(null);
  const share = useRef<SheetHandle>(null);
  const typed = useRef<SheetHandle>(null);
  const expoFit = useRef<ExpoSheet>(null);
  const expoShare = useRef<ExpoSheet>(null);
  const scope = useStyleScope();
  useEffect(() => {
    if (action.startsWith('go-')) router.push(`/${action.slice(3)}` as never);
    if (action === 'back') router.back();
    if (action === 'drawer') drawer.current?.present();
    if (action === 'fit') fit.current?.present();
    if (action === 'share') share.current?.present();
    if (action === 'typed') typed.current?.present();
    if (action === 'swap') fit.current?.dismiss(() => share.current?.present());
    if (action === 'expo-fit') expoFit.current?.present();
    if (action === 'expo-typed') expoShare.current?.present();
    if (action === 'idle') {
      expoFit.current?.dismiss();
      expoShare.current?.dismiss();
      drawer.current?.dismiss();
      fit.current?.dismiss();
      share.current?.dismiss();
      typed.current?.dismiss();
    }
  }, [action, router]);
  return (
    <>
      <LabPage seed="kroma-still-4" name="The first page" />
      <BottomSheetModal ref={drawer} {...sheetChrome(scope)} enableDynamicSizing>
        <BottomSheetView>
          <SheetRows />
        </BottomSheetView>
      </BottomSheetModal>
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
              <SheetTextInput autoFocus placeholder="Search" style={{ height: 44, color: 'white', backgroundColor: '#333', paddingHorizontal: 12 }} />
            ) : null}
          </SheetHeader>
          <SheetFlatList
            style={{ flex: 1 }}
            data={LANGUAGES}
            keyExtractor={(name) => name}
            renderItem={({ item }) => <Text style={{ padding: 18 }}>{item}</Text>}
          />
        </SheetModal>
      ))}
      <ExpoSheet ref={expoFit} enablePanDownToClose backgroundStyle={{ backgroundColor: '#1A1A20' }}>
        <ExpoView>
          <SheetRows />
        </ExpoView>
      </ExpoSheet>
      <ExpoSheet ref={expoShare} snapPoints={['85%', '100%']} enablePanDownToClose backgroundStyle={{ backgroundColor: '#1A1A20' }}>
        <ExpoInput autoFocus placeholder="Search" style={{ height: 44, color: 'white', backgroundColor: '#333', paddingHorizontal: 12, margin: 18 }} />
        <ExpoList
          style={{ flex: 1 }}
          data={LANGUAGES}
          keyExtractor={(name) => name}
          renderItem={({ item }) => <Text style={{ padding: 18 }}>{item}</Text>}
        />
      </ExpoSheet>
      <FormSheet isOpen={action === 'glass'} detents="fitToContents" prefersGrabberVisible>
        <SheetRows />
      </FormSheet>
      <FormSheet isOpen={action === 'full'} detents={[0.5, 1]} initialDetentIndex={1} prefersGrabberVisible nativeContainerStyle={{ backgroundColor: '#1A1A20' }}>
        <SheetRows />
      </FormSheet>
    </>
  );
}
