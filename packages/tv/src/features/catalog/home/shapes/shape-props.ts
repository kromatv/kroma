import type { CardSection } from '@kromatv/client/media';
import type { HeldTitle } from '#tv/features/catalog/title-menu.hook';

export type SectionTitle = CardSection['items'][number];

export interface ShapeProps {
  section: CardSection;
  onHold: (title: HeldTitle) => void;
}
