import { KitProvider } from '@kromatv/ui/kit';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render } from '@testing-library/react';
import { type ReactNode, type Ref, useImperativeHandle, useState } from 'react';
import { Alert, type AlertButton } from 'react-native';
import { vi } from 'vitest';
import { stackStub } from '#mobile/components/stack.fixture';
import { catalogueClient } from '#mobile/lib/offline/catalogue.fixture';

const answers: Record<string, unknown> = {};

/** A phone signed in to a server: what the server answers by path, every path
 *  asked, and the presses that leave the screen. */
export const signedInPhone = {
  ...catalogueClient(answers),
  answers,
  router: { push: vi.fn(), back: vi.fn(), replace: vi.fn(), canGoBack: () => true },
};

/** Forgets what the server answered and was asked, and every press. */
export function resetSignedInPhone(): void {
  for (const path of Object.keys(answers)) {
    Reflect.deleteProperty(answers, path);
  }
  signedInPhone.asked.length = 0;
  signedInPhone.router.push.mockClear();
  signedInPhone.router.back.mockClear();
  signedInPhone.router.replace.mockClear();
}

/** Draws `screen` over a fresh query cache, on a phone one types on. */
export function openScreen(screen: ReactNode) {
  const queries = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <KitProvider config={{ entry: { physicalKeyboard: true } }}>
      <QueryClientProvider client={queries}>{screen}</QueryClientProvider>
    </KitProvider>,
  );
}

const keyAndValues = (key: string, vars?: Record<string, string | number>) =>
  [key, ...Object.values(vars ?? {})].join(' ');

/** The translator: a key, then the values it was given. */
export const i18nStub = { useT: () => keyAndValues };

/** `expo-router`, whose bar is drawn over the screen. */
export const routerStub = { Stack: stackStub, useRouter: () => signedInPhone.router };

/** `react-native-safe-area-context` on a phone with no notch. */
export const safeAreaStub = {
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
};

interface SheetProps {
  ref: Ref<{ present(): void; dismiss(): void }>;
  children: ReactNode;
}

function Sheet({ ref, children }: Readonly<SheetProps>) {
  const [open, setOpen] = useState(false);
  useImperativeHandle(ref, () => ({
    present: () => setOpen(true),
    dismiss: () => setOpen(false),
  }));
  return open ? <dialog open>{children}</dialog> : null;
}

/** `@gorhom/bottom-sheet`, drawn in place once presented. */
export const bottomSheetStub = {
  BottomSheetModal: Sheet,
  BottomSheetView: ({ children }: Readonly<{ children: ReactNode }>) => children,
};

/** Keeps the system's alerts from opening, for {@link alertButton} to press. */
export function holdAlerts(): void {
  vi.spyOn(Alert, 'alert').mockImplementation(() => undefined);
}

/** The button `text` of the last alert the screen raised. */
export function alertButton(text: string): AlertButton | undefined {
  return vi
    .mocked(Alert.alert)
    .mock.calls.at(-1)?.[2]
    ?.find((button) => button.text === text);
}
