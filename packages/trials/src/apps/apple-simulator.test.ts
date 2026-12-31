import { mkdirSync, utimesSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeEach, expect, it, vi } from 'vitest';
import { emptyHome } from '../home.fixture';
import { run } from '../run';
import { AppleSimulator } from './apple-simulator';

vi.mock('../run', () => ({ run: vi.fn<typeof run>() }));

const PHONES = ['iPhone 17', 'iPhone 17 Pro'].map((name) => ({ identifier: `${name}!`, name }));
function runtime(name: string, supportedDeviceTypes: typeof PHONES) {
  return { identifier: `${name}!`, name, supportedDeviceTypes, isAvailable: true };
}

const RUNTIMES = [
  runtime('iOS 26.1', PHONES),
  runtime('iOS 27.0', PHONES.slice(0, 1)),
  { ...runtime('iOS 28.0', PHONES), isAvailable: false },
  runtime('tvOS 27.0', []),
];

function answering(said = ''): void {
  vi.mocked(run).mockImplementation((_program, args) => {
    const [, verb] = args;
    const answers: Record<string, string> = {
      list: JSON.stringify({ runtimes: RUNTIMES }),
      create: 'device-1\n',
      spawn: said,
    };
    return answers[verb ?? ''] ?? '';
  });
}

const asked = () => vi.mocked(run).mock.calls.map(([, args]) => args.slice(1).join(' '));
const iPhone = () => new AppleSimulator({ system: 'iOS', model: /^iPhone \d+ Pro$/ });

beforeEach(() => {
  vi.mocked(run).mockReset();
  answering();
});

it('turns on the newest system that has the model', () => {
  expect(iPhone().id).toBe('device-1');
  expect(asked().slice(1)).toEqual([
    'create KROMA trial iPhone 17 Pro! iOS 26.1!',
    'boot device-1',
    'bootstatus device-1 -b',
  ]);
});

it('says which device this Mac cannot simulate', () => {
  expect(() => new AppleSimulator({ system: 'tvOS', model: /4K/ })).toThrow(
    'no tvOS simulator for /4K/',
  );
});

it('follows a link and forgets the device', () => {
  const device = iPhone();

  device.follow('kroma://home');
  device.forget();

  expect(asked().slice(-3)).toEqual([
    'openurl device-1 kroma://home',
    'shutdown device-1',
    'delete device-1',
  ]);
});

it('keeps the crashes of the app and the errors of its code', async () => {
  const reports = join(await emptyHome(), 'Library', 'Logs', 'DiagnosticReports');
  mkdirSync(reports, { recursive: true });
  answering('hello\nTypeError: no film');
  const device = iPhone();
  const newCrash = (name: string, when: number) => {
    writeFileSync(join(reports, name), `crash ${name}`);
    utimesSync(join(reports, name), when, when);
  };
  newCrash('KROMA-new.ips', Date.now() / 1000 + 60);
  newCrash('KROMA-old.ips', Date.now() / 1000 - 60);
  newCrash('Other.ips', Date.now() / 1000 + 60);

  expect(device.trouble()).toEqual(['crash KROMA-new.ips', 'TypeError: no film']);
});
