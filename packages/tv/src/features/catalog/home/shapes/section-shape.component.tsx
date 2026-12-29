import type { ShapedLayout } from '@kromatv/core';
import type { ComponentType } from 'react';
import { BecauseShape } from './because-shape.component';
import { ChapterShape } from './chapter-shape.component';
import { DenseShape } from './dense-shape.component';
import { EndsShape } from './ends-shape.component';
import { EpisodesShape } from './episodes-shape.component';
import { LinesShape } from './lines-shape.component';
import { MosaicShape } from './mosaic-shape.component';
import { PersonShape } from './person-shape.component';
import type { ShapeProps } from './shape-props';
import { ShelfShape } from './shelf-shape.component';
import { StageShape } from './stage-shape.component';

const SHAPES: Record<ShapedLayout, ComponentType<ShapeProps>> = {
  because: BecauseShape,
  collection: ChapterShape,
  dense: DenseShape,
  ends: EndsShape,
  episodes: EpisodesShape,
  lines: LinesShape,
  mosaic: MosaicShape,
  person: PersonShape,
  shelf: ShelfShape,
  stage: StageShape,
};

interface SectionShapeProps extends ShapeProps {
  layout: ShapedLayout;
}

/** A section in the shape its layout gives it, which says what the section is before its heading is read. */
export function SectionShape({ layout, ...section }: Readonly<SectionShapeProps>) {
  const Shape = SHAPES[layout];
  return <Shape {...section} />;
}
