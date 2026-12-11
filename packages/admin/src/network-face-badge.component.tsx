import type { MessageKey } from '@kromatv/i18n';
import { useT } from '@kromatv/ui';
import { Badge, type BadgeTone } from '@kromatv/ui/kit';

/** How a network page draws one value of a closed set: its tone and its words. */
export interface BadgeFace {
  tone: BadgeTone;
  labelKey: MessageKey;
}

interface FaceBadgeProps<T extends string> {
  faces: Readonly<Record<T, BadgeFace>>;
  value: T;
}

/** The badge `faces` draws for `value`. */
export function FaceBadge<T extends string>({ faces, value }: Readonly<FaceBadgeProps<T>>) {
  const t = useT();
  const { tone, labelKey } = faces[value];
  return <Badge tone={tone}>{t(labelKey)}</Badge>;
}
