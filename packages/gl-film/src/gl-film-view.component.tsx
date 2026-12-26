import { requireNativeView, requireOptionalNativeModule } from 'expo';
import { type ComponentType, useEffect, useEffectEvent, useState } from 'react';
import { StyleSheet, type ViewProps } from 'react-native';
import type { GlFilm } from './film';
import { packFilm } from './pack';
import type { GlFilmViewProps } from './view-props';

interface NativeFilms {
  /** Takes a film in, and gives the number it goes by, or zero when it cannot read it. */
  keep: (film: Uint8Array) => number;
  drop: (film: number) => void;
}

interface NativeFilmProps extends ViewProps {
  film: number;
  /** Zero until the film begins. */
  begun: number;
  mayEnd: boolean;
  onReady?: () => void;
  onEnd?: () => void;
  onFail?: () => void;
}

const films = requireOptionalNativeModule<NativeFilms>('GlFilm');
const NativeFilm: ComponentType<NativeFilmProps> | null = films && requireNativeView('GlFilm');

const LOST = 0;

/** The number that the native side knows the film by, once it has it. */
function useKept(film: GlFilm): number | null {
  const [kept, setKept] = useState<number | null>(null);
  useEffect(() => {
    const bytes = packFilm(film);
    const id = films?.keep(bytes) ?? LOST;
    console.error(`IntroLab kept ${id} of ${bytes.length} bytes, module ${films !== null}`);
    // oxlint-disable-next-line react-compiler/set-state-in-effect -- the film is taken in only for a view that is there, and dropped with it.
    setKept(id);
    return () => films?.drop(id);
  }, [film]);
  return kept;
}

/** Plays a film over the whole of what it is in. */
export function GlFilmView({
  film,
  begun,
  mayEnd,
  onReady,
  onEnd,
  onFail,
}: Readonly<GlFilmViewProps>) {
  const kept = useKept(film);
  const isLost = useEffectEvent(() => onFail?.());

  useEffect(() => {
    if (kept === LOST) {
      isLost();
    }
  }, [kept]);

  return NativeFilm && kept ? (
    <NativeFilm
      key={kept}
      style={StyleSheet.absoluteFill}
      film={kept}
      begun={begun ?? 0}
      mayEnd={mayEnd}
      onReady={onReady}
      onEnd={onEnd}
      onFail={onFail}
    />
  ) : null;
}
