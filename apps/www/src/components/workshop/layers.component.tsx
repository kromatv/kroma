import { lazy, useState } from 'react';
import { Choice } from '#site/components/choice.component';
import { Exhibit } from '#site/components/workshop/exhibit.component';
import { type Layer, LAYERS } from '#site/lib/workshop/layers';

const LiveLayers = lazy(() =>
  import('#site/components/workshop/live-layers.component').then((mod) => ({
    default: mod.LiveLayers,
  })),
);

export interface LayersProps {
  label: string;
  caption: string;
  /** What is chosen, for a reader who hears the page. */
  choice: string;
  names: Record<Layer, string>;
}

/** A Kromie that the reader takes apart and puts together again. */
export function Layers({ label, caption, choice, names }: Readonly<LayersProps>) {
  const [upTo, setUpTo] = useState<Layer>('light');
  const options = LAYERS.map((value) => ({ value, label: names[value] }));
  return (
    <Exhibit
      still="kromie-layers"
      label={label}
      caption={caption}
      controls={<Choice name={choice} options={options} value={upTo} onChoose={setUpTo} />}
    >
      <LiveLayers upTo={upTo} />
    </Exhibit>
  );
}
