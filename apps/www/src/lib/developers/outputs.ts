export interface Printed {
  text: string;
  tone?: 'good' | 'bad' | 'quiet';
}

const line = (text: string, tone?: Printed['tone']): Printed => ({ text, tone });

/** What each command prints for the example module, as it printed it. */
export const OUTPUTS = {
  tests: [
    line('running 5 tests', 'quiet'),
    line('a_film_leaves_the_list_once_it_was_watched ... ok', 'good'),
    line('a_kept_film_is_listed_with_who_kept_it ... ok', 'good'),
    line('nobody_keeps_a_film_without_an_account ... ok', 'good'),
    line('the_home_row_holds_what_fits_the_evening ... ok', 'good'),
    line('the_webhook_hears_which_film_was_picked ... ok', 'good'),
    line(''),
    line('5 passed; 0 failed; finished in 0.01s'),
  ],
  refused: [
    line('the_webhook_hears_which_film_was_picked ... FAILED', 'bad'),
    line(''),
    line('tv.acme.tonight calls out for purpose `webhook`,'),
    line('which its module.json does not declare in'),
    line('permissions.net.connect, so the host refuses'),
    line('every such call'),
  ],
  allowed: [
    line('the_webhook_hears_which_film_was_picked ... ok', 'good'),
    line(''),
    line('1 passed; 0 failed; finished in 0.01s'),
  ],
  watched: [
    line('a_film_leaves_the_list_once_it_was_watched ... ok', 'good'),
    line(''),
    line('1 passed; 0 failed; finished in 0.01s'),
  ],
  audit: [
    line('Declared', 'quiet'),
    line('  net.connect  {"purpose":"webhook",'),
    line('                "to":["setting:webhook"]}'),
    line('Connections attempted', 'quiet'),
    line('  none'),
    line('Programs asked for', 'quiet'),
    line('  none'),
    line('Files asked of the host', 'quiet'),
    line('  none'),
    line('Driven', 'quiet'),
    line('  200  POST /_job/run/tonight.pick'),
    line('  202  POST /_event/viewing.ended'),
    line(''),
    line('Nothing outside the declaration.', 'good'),
  ],
  publish: [
    line('publish to github.com/acme/tonight'),
    line('  release  tv.acme.tonight@0.1.0'),
    line('  upload   tv.acme.tonight.kmod (518 KB)'),
    line('  upload   tv.acme.tonight.kmod.sha256'),
    line('  registry 15 files to kroma-registry'),
    line(''),
    line('registry: https://github.com/acme/tonight', 'good'),
    line('  add it under Admin > Modules > Registries'),
    line('  signed with ed25519-s/Bh0rl/HMrMiNa/1oJEmAow…'),
  ],
} as const satisfies Record<string, readonly Printed[]>;

/** How a catalog is written in the community list. */
export const COMMUNITY_ENTRY = `{
  "id": "acme-tonight",
  "name": "Tonight",
  "author": "Acme",
  "repo": "acme/tonight",
  "url": "https://raw.githubusercontent.com/acme/tonight/kroma-registry/registry.json",
  "prefix": "tv.acme"
}`;
