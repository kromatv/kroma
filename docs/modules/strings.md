# Translate a module

Every string a person reads is a key, and a module ships its own catalogs.
This guide adds a message, reads it from the page and from the component, and
describes the module in the Store in several languages.

## Add a message

A module keeps its catalogs in `locales/`: `en.json`, `fr.json`, and one file
for each other language it speaks. They resolve before the core's catalogs.
English is the language a module is written in. Any other language may lack a
message, which then reads in English.

Add a message in English and in French:

```bash
bun run kroma i18n new page.empty "Nothing yet" fr="Rien pour l'instant"
```

`kroma i18n` is the tool the app uses for its own catalogs, run over this
module. With no argument it shows how far each language has come, and `todo`,
`fill`, `rename`, `rm`, `unused` and `check` work as in
[the i18n guide](../i18n.md).

A module with many strings can keep one folder per language instead, laid out
like the app's catalogs:

```
locales/
  en/
    nav.json          one file per namespace: the keys that start with nav.
    settings/         or a folder, where a namespace is split
      advanced.json
  fr/
    nav.json
    i18n.lock
```

Both layouts work everywhere: the page's build, the component, `kroma check`
and `kroma i18n`. A `locales/` that holds a folder is read as folders. The
bundle is the same either way: one `locales/<code>.json` per language, the
files of a folder merged, without the locks. See
[the i18n guide](../i18n.md#modules).

## Read it from the page

`useT` from `@kromatv/sdk` translates a key:

```tsx
const t = useT();

return <Text>{t('page.hello', { answer: hello.answer })}</Text>;
```

The keys are typed. `kroma dev` and `kroma check` write
`ui/src/messages.d.ts`, and `useT` then refuses a key the module does not have,
or a call that misses a variable its message names.

## Read it from the component

The component reads the same files, so the module has one store of strings and
not one per half. `embedded_locales!()` finds the catalogs when the crate
compiles, and `i18n::engine` resolves them the way the core resolves its own,
so a plural or a `{name}` reads the same in the component as on the page:

```rust
use std::sync::OnceLock;

use kroma::i18n::{self, I18n, Translator};

const CATALOGS: &[(&str, &str)] = kroma::embedded_locales!();

pub fn strings(locale: &str) -> Translator<'static> {
    static ENGINE: OnceLock<I18n> = OnceLock::new();
    ENGINE
        .get_or_init(|| i18n::engine(CATALOGS).expect("this module's catalogs"))
        .translator(locale)
}
```

A key that another language lacks falls back to English, then to the key
itself. To translate for a person, use the `language` of the signed-in user,
which is what every other part of the app reads.

A module whose strings must also reach something that is neither the page nor
the component, such as the channel the Roku module installs on a box, ships
the same JSON there instead of restating it in that language.

## Describe the module in the Store

What a module says about itself lives in `module.json`, not in `locales/`. The
Store and the guided setup show a module before its bundle is on the server,
and the registry copies these fields out of the manifest:

```json
{
  "name": "Remote access",
  "description": "Reach your server from outside your home over HTTPS.",
  "tagline": "Watch your films and series away from home.",
  "translations": {
    "fr": {
      "name": "Accès distant",
      "tagline": "Regardez vos films et vos séries loin de chez vous."
    }
  }
}
```

`name` and `description` are in English. `tagline` is one English sentence
that says what the module does for a household. `translations` gives the three
in each other language the module speaks, by language tag. A field left out
reads in English, and the setup offers a module that has no `tagline` by its
description.

Which modules the setup offers, and in what order, is the official registry's
list, `SETUP_OFFER` in
[`apps/modules/src/lib/setup-offer.ts`](../../apps/modules/src/lib/setup-offer.ts),
not a manifest field: a module cannot put itself in the setup.

### Say what changed

`news` tells the people who use the module what changed, one English sentence
a day, by date. Each language of `translations` can hold its own `news`, and a
day it leaves out reads in English:

```json
{
  "news": {
    "2026-12-26": "The Downloads page opens at once."
  },
  "translations": {
    "fr": {
      "news": {
        "2026-12-26": "La page Téléchargements s'ouvre tout de suite."
      }
    }
  }
}
```

The module's page shows them under **What's new**, the newest first, and a
waiting update shows the newest one the installed version does not have. Write
one for a change people notice, in at most 300 characters, and leave the rest
to the commit log. The date is the day of the change, not a version, since the
release picks the version. The Store reads the ten newest.

### Show its pages

`screenshots` lists pictures of the module's pages, the best first, by their
https address. Each language of `translations` can hold its own, and a language
that has none sees the English ones:

```json
{
  "screenshots": ["https://example.org/notes/list-en.webp"],
  "translations": {
    "fr": {
      "screenshots": ["https://example.org/notes/list-fr.webp"]
    }
  }
}
```

The module's page shows them in a row and opens the one that is pressed. The
frame is 16 by 10, so take them at 1600 by 1000. Give at most eight, each a PNG,
a JPEG or a WebP of at most 4 MB. The address answers with the picture itself,
with no redirect. Give a picture that changes a new address: a browser keeps the
old one for a day.

The server fetches them, never the browser, so the host of the pictures does not
learn who reads the page. Use titles anyone may show, such as the open films of
the Blender Studio, and no real name or address.

The pictures of the first-party modules are in
[`apps/modules/public/screenshots`](../../apps/modules/public/screenshots), a
folder for each module, and modules.kroma.tv serves them.

## Next steps

- [Notify people](notifications.md), whose wording is keys too.
- [Publish a module](publishing.md)
