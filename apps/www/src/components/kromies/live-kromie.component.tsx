import { Kromie, type KromieName, type Mood, type MoveName } from '@kromatv/kromies';
import type { ReactNode } from 'react';
import { useCompany } from '#site/components/kromies/use-company.hook';
import type { KromiePart } from '#site/lib/kromie-parts';

interface Act {
  mood: Mood;
  move: MoveName;
}

interface Role {
  who: KromieName;
  alone: Act;
  /** What it does when someone comes to it. */
  met: Act;
  wears?: ReactNode;
}

const ROLES: Record<KromiePart, Role> = {
  welcome: {
    who: 'coco',
    alone: { mood: 'joy', move: 'wave' },
    met: { mood: 'laugh', move: 'cheer' },
    wears: <Kromie.Cap />,
  },
  build: {
    who: 'pop',
    alone: { mood: 'joy', move: 'dance' },
    met: { mood: 'star', move: 'cheer' },
    wears: <Kromie.Headphones />,
  },
  think: {
    who: 'kiwi',
    alone: { mood: 'think', move: 'think' },
    met: { mood: 'joy', move: 'wave' },
    wears: <Kromie.Glasses />,
  },
  write: {
    who: 'azu',
    alone: { mood: 'calm', move: 'breathe' },
    met: { mood: 'wink', move: 'wave' },
    wears: (
      <>
        <Kromie.Beanie />
        <Kromie.Laptop />
      </>
    ),
  },
  lost: {
    who: 'indi',
    alone: { mood: 'sad', move: 'breathe' },
    met: { mood: 'joy', move: 'wave' },
  },
  thank: {
    who: 'vio',
    alone: { mood: 'love', move: 'breathe' },
    met: { mood: 'laugh', move: 'cheer' },
    wears: <Kromie.Bow />,
  },
};

export interface LiveKromieProps {
  plays: KromiePart;
  /** What stands in for it until it is there. */
  picture: ReactNode;
}

/** A Kromie that looks at the pointer, and is glad when someone comes to it. */
export function LiveKromie({ plays, picture }: Readonly<LiveKromieProps>) {
  const { who, alone, met, wears } = ROLES[plays];
  const { inCompany, ...pointer } = useCompany();
  return (
    <div {...pointer}>
      <Kromie.Root
        who={who}
        {...(inCompany ? met : alone)}
        fallback={picture}
        className="aspect-square w-full"
      >
        {wears}
      </Kromie.Root>
    </div>
  );
}
