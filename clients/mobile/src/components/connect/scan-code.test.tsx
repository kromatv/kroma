// @vitest-environment jsdom

import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

interface Permission {
  granted: boolean;
}

const phone = vi.hoisted(() => ({
  authorize: vi.fn<(code: string) => Promise<void>>(),
  buzz: vi.fn(async (_kind: string) => undefined),
  granted: vi.fn<() => Promise<Permission>>(),
  ask: vi.fn<() => Promise<Permission>>(),
  read: vi.fn<(data: string) => void>(),
}));

interface CameraViewProps {
  onBarcodeScanned: (scan: { data: string }) => void;
}

function CameraView({ onBarcodeScanned }: Readonly<CameraViewProps>) {
  phone.read.mockImplementation((data) => onBarcodeScanned({ data }));
  return <p>viewfinder</p>;
}

vi.mock('#mobile/components/ui', () => import('#mobile/components/ui/states.component'));
vi.mock('expo-haptics', () => ({
  NotificationFeedbackType: { Success: 'success', Error: 'error' },
  notificationAsync: phone.buzz,
}));
vi.mock('#mobile/components/connect/camera', () => ({
  camera: {
    Camera: { getCameraPermissionsAsync: phone.granted, requestCameraPermissionsAsync: phone.ask },
    CameraView,
  },
}));
vi.mock('#mobile/lib/i18n', () => ({ useT: () => (key: string) => key }));
vi.mock('#mobile/lib/session', () => ({
  useClient: () => ({ accounts: { quickConnect: { authorize: phone.authorize } } }),
}));

const { ScanCode } = await import('./scan-code.component');

async function open() {
  const onConnected = vi.fn();
  await act(async () => render(<ScanCode onConnected={onConnected} />));
  return onConnected;
}

const press = (key: string) =>
  act(async () => fireEvent.click(screen.getByRole('button', { name: key })));

const point = (data: string) => act(async () => phone.read(data));

const typeIn = async (code: string) => {
  for (const digit of code) {
    fireEvent.click(screen.getByRole('button', { name: digit }));
  }
  await act(async () => undefined);
};

beforeEach(() => {
  phone.authorize.mockReset().mockResolvedValue();
  phone.granted.mockReset().mockResolvedValue({ granted: true });
  phone.ask.mockReset().mockResolvedValue({ granted: true });
  phone.buzz.mockClear();
});

afterEach(cleanup);

describe('the code keyed in', () => {
  it('connects the television at its fourth digit', async () => {
    const onConnected = await open();

    await typeIn('123');
    const early = phone.authorize.mock.calls.length;
    await press('4');

    expect(early).toBe(0);
    expect(phone.authorize).toHaveBeenCalledExactlyOnceWith('1234');
    expect(onConnected).toHaveBeenCalledOnce();
    expect(phone.buzz).toHaveBeenCalledExactlyOnceWith('success');
  });

  it('gives back the digit deleted', async () => {
    await open();

    await typeIn('129');
    await press('Delete');
    await typeIn('34');

    expect(phone.authorize).toHaveBeenCalledExactlyOnceWith('1234');
  });

  it('says a code nobody shows is wrong, until the next digit', async () => {
    phone.authorize.mockRejectedValue(new Error('404'));
    const onConnected = await open();

    await typeIn('1234');
    const said = screen.queryByText('connect.invalidCode');
    await press('5');

    expect(said).toBeTruthy();
    expect(screen.queryByText('connect.invalidCode')).toBeNull();
    expect(onConnected).not.toHaveBeenCalled();
    expect(phone.buzz).toHaveBeenCalledExactlyOnceWith('error');
  });

  it('starts over after a wrong one', async () => {
    phone.authorize.mockRejectedValueOnce(new Error('404'));
    const onConnected = await open();

    await typeIn('1234');
    await typeIn('5678');

    expect(phone.authorize).toHaveBeenLastCalledWith('5678');
    expect(onConnected).toHaveBeenCalledOnce();
  });
});

describe('the code pointed at', () => {
  it('connects the television whose QR is read, once', async () => {
    phone.authorize.mockReturnValue(new Promise(() => undefined));
    await open();

    await point('https://kroma.test/connect?code=4321');
    await point('https://kroma.test/connect?code=4321');

    expect(phone.authorize).toHaveBeenCalledExactlyOnceWith('4321');
  });

  it('sends one of two readings that come at once', async () => {
    phone.authorize.mockReturnValue(new Promise(() => undefined));
    await open();

    await act(async () => {
      phone.read('4321');
      phone.read('4321');
    });

    expect(phone.authorize).toHaveBeenCalledOnce();
  });

  it('ignores a QR while the code keyed in is on its way', async () => {
    phone.authorize.mockReturnValue(new Promise(() => undefined));
    await open();

    await typeIn('1234');
    await point('4321');

    expect(phone.authorize).toHaveBeenCalledExactlyOnceWith('1234');
  });

  it('ignores a QR that holds no code', async () => {
    await open();

    await point('https://example.test/menu');

    expect(phone.authorize).not.toHaveBeenCalled();
  });

  it('reads another QR once the first was refused', async () => {
    phone.authorize.mockRejectedValueOnce(new Error('404'));
    await open();

    await point('1111');
    await point('2222');

    expect(phone.authorize.mock.calls).toEqual([['1111'], ['2222']]);
  });
});

describe('the viewfinder', () => {
  it('waits to be asked for on a phone that has not allowed the camera', async () => {
    phone.granted.mockResolvedValue({ granted: false });
    await open();
    const before = screen.queryByText('viewfinder');

    await act(async () => fireEvent.click(screen.getByText('connect.scanTvQr')));

    expect(before).toBeNull();
    expect(screen.getByText('viewfinder')).toBeTruthy();
  });

  it('stays closed when the camera is refused', async () => {
    phone.granted.mockResolvedValue({ granted: false });
    phone.ask.mockResolvedValue({ granted: false });
    await open();

    await act(async () => fireEvent.click(screen.getByText('connect.scanTvQr')));

    expect(screen.queryByText('viewfinder')).toBeNull();
  });
});
