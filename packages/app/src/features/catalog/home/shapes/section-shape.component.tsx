import type { SectionLayout } from '@kromatv/client/media';
import { isShaped, type ShapedLayout } from '@kromatv/core';
import { growth, useTextScale } from '@kromatv/ui/kit';
import type { ComponentType, ReactNode } from 'react';
import type { ShapedSection } from '../row-entry';
import { BecauseShape } from './because-shape.component';
import { ChapterShape } from './chapter-shape.component';
import { DenseShape } from './dense-shape.component';
import { EndsShape } from './ends-shape.component';
import { EpisodesShape } from './episodes-shape.component';
import { GenreShape } from './genre-shape.component';
import { LinesShape } from './lines-shape.component';
import { PersonShape } from './person-shape.component';
import type { ShapeProps } from './shape-props';
import { ShelfShape } from './shelf-shape.component';
import { StageShape } from './stage-shape.component';

const LARGE_TEXT = 1.6;

const SHAPES: Record<ShapedLayout, ComponentType<ShapeProps>> = {
  collection: ChapterShape,
  episodes: EpisodesShape,
  stage: StageShape,
  because: BecauseShape,
  person: PersonShape,
  mosaic: GenreShape,
  dense: DenseShape,
  lines: LinesShape,
  ends: EndsShape,
  shelf: ShelfShape,
};

interface SectionShapeProps extends ShapedSection {
  layout: SectionLayout;
  /** What the shell draws over any row, `line` in place of the section's reason. */
  renderHeading: ShapeProps['renderHeading'];
  /** The section as a plain row. */
  children: ReactNode;
}

/** A section of the home in the shape its layout names, or its heading over a plain row: for a
 *  layout with no shape here, and for text too large to stand on a picture. */
export function SectionShape({ layout, children, ...section }: Readonly<SectionShapeProps>) {
  const large = useTextScale(growth.body) >= LARGE_TEXT;
  if (isShaped(layout) && !large) {
    const Shape = SHAPES[layout];
    return <Shape {...section} />;
  }
  return (
    <>
      {section.renderHeading()}
      {children}
    </>
  );
}
