import { requireOptionalNativeModule } from 'expo';

export interface FrameReport {
  wall: number;
  gaps: number[];
  threads: Record<string, number>;
  memory: number;
}

interface LagLabNative {
  start(): Promise<void>;
  stop(): Promise<FrameReport>;
  scroll(axis: 'x' | 'y', speed: number, ms: number): Promise<Record<string, unknown>>;
  views(): Promise<number>;
  hold(): Promise<boolean>;
  menu(): Promise<string[]>;
  pick(at: number): Promise<string>;
  profileStart(hertz: number): void;
  profileStop(): string;
}

export const lagLab = requireOptionalNativeModule<LagLabNative>('LagLab');
