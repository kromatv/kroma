import type { ReactNode } from 'react';
import { PlusLockup } from '#site/components/plus/plus-lockup.component';
import { SpectrumHeading } from '#site/components/plus/spectrum-heading.component';

export interface PlusNoticeProps {
  title: string;
  lead: string;
  /** What is left to do about it. */
  children?: ReactNode;
}

/** A page of KROMA+ that says one thing, read out again when it changes. */
export function PlusNotice({ title, lead, children }: Readonly<PlusNoticeProps>) {
  return (
    <div className="flex flex-col items-center text-center">
      <PlusLockup className="h-8 sm:h-9" />
      <div aria-live="polite">
        <h1 className="mt-9 text-balance font-display text-5xl font-extrabold leading-none text-text sm:text-7xl">
          <SpectrumHeading text={title} />
        </h1>
        <p className="mx-auto mt-6 max-w-xl text-pretty text-lg leading-relaxed text-muted">
          {lead}
        </p>
      </div>
      {children ? <div className="mt-11 flex w-full justify-center">{children}</div> : null}
    </div>
  );
}
