import { IconArrowRight } from '@tabler/icons-react';
import { JoinButton } from '#site/components/download/join-button.component';
import { join } from '#site/components/download/links.component';
import { L } from '#site/components/localized-link';
import { m } from '#site/paraglide/messages';

/** The two steps of Google Play's closed test, in the order a tester takes them. */
export function AndroidBetaJoins() {
  return (
    <>
      <JoinButton href={join.playGroup} channel="Google Play" label={m.android_beta_join_group()} />
      <L
        to="/beta/android"
        className="group flex items-center justify-between gap-3 rounded-xl border border-border-strong px-5 py-3 text-sm font-semibold transition-colors hover:bg-wash"
      >
        {m.android_beta_action()}
        <IconArrowRight
          size={17}
          aria-hidden
          className="shrink-0 transition-transform group-hover:translate-x-0.5"
        />
      </L>
    </>
  );
}
