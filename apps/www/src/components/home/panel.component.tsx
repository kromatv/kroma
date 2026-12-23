import type { ReactNode } from 'react';
import { Lead, PanelTitle } from '#site/components/title.component';

export interface PanelProps {
  title: string;
  body: ReactNode;
  /** What the panel shows, under its words. */
  children: ReactNode;
  /** The colour the panel is lit in, from the KROMA ring. Left out, what it shows has a light of
   *  its own. */
  light?: string;
  className?: string;
}

/** A lit box of the home page: a title, a sentence, and a scene. */
export function Panel({ title, body, children, light, className = '' }: Readonly<PanelProps>) {
  return (
    <article className={`panel ${className}`.trimEnd()}>
      {light && <span className="panel-light" style={{ backgroundColor: light }} aria-hidden />}
      <div className="relative max-w-[34rem] p-6 pb-0 sm:p-9 sm:pb-0">
        <PanelTitle>{title}</PanelTitle>
        <Lead className="mt-3">{body}</Lead>
      </div>
      {children}
    </article>
  );
}
