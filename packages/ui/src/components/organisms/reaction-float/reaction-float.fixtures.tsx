import { useEffect, useState } from 'react';
import type { ReactionFaceKind } from '#ui/components/atoms/reaction-face';
import {
  type FloatingReaction,
  REACTION_FLOAT_MS,
  ReactionFloat,
} from './reaction-float.component';

const SENT: readonly { kind: ReactionFaceKind; name?: string }[] = [
  { kind: 'heart', name: 'Ana' },
  { kind: 'fire', name: 'Léo' },
  { kind: 'laugh' },
  { kind: 'wow', name: 'Mia' },
];
const EVERY_MS = 700;

const float = (id: number): FloatingReaction => {
  const { kind, name } = SENT[id % SENT.length] ?? { kind: 'heart' };
  return { id, kind, name, label: `${name ?? 'You'} reacted: ${kind}` };
};

export function Sent({ size }: Readonly<{ size?: number }>) {
  const [last, setLast] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => setLast((id) => id + 1), EVERY_MS);
    return () => clearInterval(timer);
  }, []);
  const up = Math.ceil(REACTION_FLOAT_MS / EVERY_MS);
  const first = Math.max(0, last - up + 1);
  const reactions = Array.from({ length: last - first + 1 }, (_, at) => float(first + at));
  return <ReactionFloat reactions={reactions} size={size} />;
}
