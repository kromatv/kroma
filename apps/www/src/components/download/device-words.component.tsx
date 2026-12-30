import type { ReactNode } from 'react';
import { Disclosure } from '#site/components/download/disclosure.component';
import { StepList } from '#site/components/download/step-list.component';
import { L } from '#site/components/localized-link';
import { textLink } from '#site/components/text-link';
import { m } from '#site/paraglide/messages';

export interface DeviceWordsProps {
  title: string;
  /** What the app is on this device, in a sentence or two. */
  body: string;
  /** What the device must be: `webOS 4.0+`. */
  needs?: string;
  /** How to install it, one step after the other. */
  steps?: readonly string[];
  /** The page of the documentation about it: `/docs/lg-tv`. */
  guide?: string;
  /** How to get it. */
  children: ReactNode;
}

function InstallHelp({ steps, guide }: Readonly<Pick<DeviceWordsProps, 'steps' | 'guide'>>) {
  return (
    <div className="mt-6 max-w-xl">
      <Disclosure label={m.download_install_help()}>
        {steps && <StepList steps={steps} />}
        {guide && (
          <L to={guide} className={`mt-4 inline-block ${textLink}`}>
            {m.download_ui_detailed_steps()}
          </L>
        )}
      </Disclosure>
    </div>
  );
}

/** KROMA for one device: what it is, how to get it, and how to install it. */
export function DeviceWords({
  title,
  body,
  needs,
  steps,
  guide,
  children,
}: Readonly<DeviceWordsProps>) {
  return (
    <article>
      <h2 className="big-title text-[clamp(2.1rem,1.2rem+3vw,3.75rem)] font-extrabold leading-[0.98] tracking-[-0.045em]">
        {title}
      </h2>
      <p className="mt-4 max-w-xl text-pretty leading-relaxed text-muted sm:mt-5 sm:text-lg">
        {body}
      </p>
      <div className="mt-6 max-w-md space-y-4 sm:mt-8">{children}</div>
      {needs && <p className="mt-5 text-sm text-muted">{needs}</p>}
      {(steps ?? guide) && <InstallHelp steps={steps} guide={guide} />}
    </article>
  );
}
