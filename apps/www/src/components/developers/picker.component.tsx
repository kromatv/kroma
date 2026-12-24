import { type ReactNode, useId, useState } from 'react';
import { SourceWindow } from '#site/components/developers/source-window.component';
import { TabList } from '#site/components/developers/tab-list.component';
import { Rich } from '#site/components/rich.component';
import { textLink } from '#site/components/text-link';
import { guide } from '#site/lib/developers/guides';
import type { Source } from '#site/lib/developers/scenes';
import { m } from '#site/paraglide/messages';

export interface Pick {
  id: string;
  label: string;
  body: string;
  sources: () => Source[];
  /** The guide that says more, by its file in `docs/modules`. */
  guide?: string;
}

export interface PickerProps {
  label: string;
  picks: readonly Pick[];
  /** Whether the choices are names of files. */
  isFiles?: boolean;
}

function More({ file }: Readonly<{ file: string }>): ReactNode {
  return (
    <a href={guide(file)} target="_blank" rel="noreferrer noopener" className={textLink}>
      {m.dev_guide()}
    </a>
  );
}

/** Things to choose from, and for the one chosen, a sentence and its code. */
export function Picker({ label, picks, isFiles = false }: Readonly<PickerProps>) {
  const [chosen, setChosen] = useState<string>();
  const panel = useId();
  const pick = picks.find(({ id }) => id === chosen) ?? picks[0];
  if (!pick) {
    return null;
  }
  return (
    <div className={isFiles ? 'dev-picker dev-picker-files' : 'dev-picker'}>
      <TabList
        label={label}
        choices={picks}
        value={pick.id}
        onChange={setChosen}
        controls={panel}
      />
      <div id={panel} role="tabpanel" className="min-w-0">
        <p className="mb-5 max-w-[42rem] text-pretty text-lg leading-relaxed text-muted">
          <Rich>{pick.body}</Rich> {pick.guide && <More file={pick.guide} />}
        </p>
        <SourceWindow key={pick.id} sources={pick.sources()} />
      </div>
    </div>
  );
}
