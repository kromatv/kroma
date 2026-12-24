import { useState } from 'react';
import { NotedLines } from '#site/components/developers/noted-lines.component';
import { SourceFrame } from '#site/components/developers/source-frame.component';
import { Rich } from '#site/components/rich.component';
import { textLink } from '#site/components/text-link';
import { guide } from '#site/lib/developers/guides';
import type { Note, Walk } from '#site/lib/developers/walk';
import { m } from '#site/paraglide/messages';

interface NotesProps {
  notes: readonly Note[];
  lit?: number;
  onChoose: (note: number) => void;
}

function Notes({ notes, lit, onChoose }: Readonly<NotesProps>) {
  return (
    <ol className="dev-notes">
      {notes.map(({ says }, index) => (
        <li key={says()}>
          <button
            type="button"
            aria-pressed={index === lit}
            onClick={() => onChoose(index)}
            className="dev-note"
          >
            <span className="dev-number" aria-hidden>
              {index + 1}
            </span>
            <span className="min-w-0">
              <Rich>{says()}</Rich>
            </span>
          </button>
        </li>
      ))}
    </ol>
  );
}

function Outside({ href, children }: Readonly<{ href: string; children: string }>) {
  return (
    <a href={href} target="_blank" rel="noreferrer noopener" className={textLink}>
      {children}
    </a>
  );
}

function Story({ body, picture }: Readonly<Pick<Walk, 'body' | 'picture'>>) {
  return (
    <div className="dev-walk-text">
      <p className="text-pretty text-lg leading-relaxed text-muted">
        <Rich>{body()}</Rich>
      </p>
      {picture && (
        <img src={picture.src} alt={picture.alt()} loading="lazy" className="dev-walk-picture" />
      )}
    </div>
  );
}

function Leads({ walk, next, onNext }: Readonly<WalkPanelProps>) {
  return (
    <p className="mt-6 flex flex-wrap gap-x-8 gap-y-3">
      {next && (
        <button type="button" onClick={() => onNext(next.id)} className={textLink}>
          {m.dev_walk_next({ name: next.label() })}
        </button>
      )}
      {walk.guide && <Outside href={guide(walk.guide)}>{m.dev_guide()}</Outside>}
      {walk.whole && <Outside href={walk.whole}>{m.dev_small_source()}</Outside>}
    </p>
  );
}

interface Reading {
  file: number;
  lit?: number;
}

export interface WalkPanelProps {
  walk: Walk;
  /** What comes after this one. */
  next?: Walk;
  onNext: (id: string) => void;
}

const readingOf = (notes: readonly Note[], lit: number): Reading => ({
  file: notes[lit]?.file ?? 0,
  lit,
});

/** One piece of code beside what its lines do. */
export function WalkPanel({ walk, next, onNext }: Readonly<WalkPanelProps>) {
  const { notes } = walk;
  const [{ file, lit }, setReading] = useState(() => readingOf(notes, 0));
  const sources = walk.sources();
  const source = sources[file];
  return (
    <div className="dev-walk">
      <Story body={walk.body} picture={walk.picture} />
      <div className="dev-walk-code">
        <SourceFrame sources={sources} at={file} onOpen={(at) => setReading({ file: at })}>
          {source && <NotedLines key={file} source={source} file={file} notes={notes} lit={lit} />}
        </SourceFrame>
      </div>
      <div className="dev-walk-notes">
        <Notes notes={notes} lit={lit} onChoose={(note) => setReading(readingOf(notes, note))} />
        <Leads walk={walk} next={next} onNext={onNext} />
      </div>
    </div>
  );
}
