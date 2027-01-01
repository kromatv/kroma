import { MainAction } from '#site/components/download/main-action.component';
import { join } from '#site/lib/store-links';
import { m } from '#site/paraglide/messages';

/** The three pages that lead a tester to KROMA on Google Play, in the order they are opened. */
export function PlayTesters() {
  return (
    <>
      <MainAction
        kind="page"
        href={join.playGroup}
        note="1 · Google Groups"
        label={m.android_beta_join_group()}
      />
      <MainAction
        kind="page"
        href={join.playOptIn}
        note="2 · Google Play"
        label={m.android_beta_join_play()}
      />
      <MainAction
        kind="page"
        href={join.playStore}
        note="3 · Google Play"
        label={m.android_beta_install_play()}
      />
    </>
  );
}
