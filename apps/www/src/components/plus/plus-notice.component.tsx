import type { ReactNode } from 'react';
import { PlusLockup } from '#site/components/plus/plus-lockup.component';
import { Lead, PageTitle } from '#site/components/title.component';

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
        <PageTitle className="mt-9">{title}</PageTitle>
        <Lead className="mx-auto mt-6 max-w-xl">{lead}</Lead>
      </div>
      {children ? <div className="mt-11 flex w-full justify-center">{children}</div> : null}
    </div>
  );
}
