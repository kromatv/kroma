# Feature flags

A flag puts a feature behind a switch. The owner says who has it, under
**Server** > **Features**: everyone, the administrators, the people they choose,
or nobody. The web, phone and television apps follow at once, and the server
refuses the feature to everyone else.

```bash
bun run flags                    # every flag, and what is wrong with any
bun run flags new                # create one: it asks for the name and a sentence
bun run flags where watchTogether
bun run flags release previewClips
bun run flags rm previewClips
```

## Add one

```bash
bun run flags new previewClips "Preview clips" "A short clip plays when you stop on a title." \
  --fr "Extraits" --fr-hint "Un court extrait se lance quand vous vous arrêtez sur un titre."
```

That is the whole declaration. The command writes the flag everywhere it has to
exist: the list, the server's `Flag` enum, and the words the owner reads. The key
is typed on both sides from then on, so a wrong one does not compile.

A new flag is a **beta**: nobody has it until an owner turns it on.
`--released` starts it on for everyone, for a feature that is already finished.

The two sentences go into every language in the same pull request:
`bun run i18n todo <language> flags.` lists them.

## Use it in an app

```tsx
import { Feature, useFlag } from '@kromatv/core/react';

const hasClips = useFlag('previewClips');

<Feature flag="previewClips" fallback={<Still />}>
  <Clip />
</Feature>;
```

It is the same on the web, the phone and the television. The answer comes with
the signed-in account, so reading a flag asks the server nothing, and a change
draws the component again.

A query behind a flag takes `enabled: useFlag('previewClips')`, so an account
without the feature does not ask for it.

## Use it on the server

```rust
use crate::model::flags::Flag;
use crate::services::flags;

if flags::is_on(&state, Flag::PreviewClips, &user) { … }   // this account
if flags::is_offered(&state, Flag::PreviewClips) { … }     // anybody at all
```

A whole set of routes goes behind a flag in `api/router.rs`:

```rust
.merge(flags::behind(state, Flag::PreviewClips, clips::routes()))
```

An account without the feature gets a `404`, the answer of a server from before
the feature. An app that is not up to date hides it too.

A job that prepares something for a feature asks `is_offered` before it starts, so
a feature that is off costs nothing.

**Put the flag on both sides.** The app hides the feature. Only the server can
refuse it.

## Try it

Every beta is on in `bun run dev`. Set `KROMA_BETA_FEATURES=0` to see what a new
server shows, and `1` on a test server that should have them all. A choice made on
the page wins over both.

In a test, the server's side takes a choice:

```rust
flags::choose(&t.state, Flag::PreviewClips, &Audience::Everyone);
```

and the app's side takes a provider. With none around it, a released feature is on
and a beta is off.

```tsx
<FlagsProvider value={{ previewClips: true }}>
  <Home />
</FlagsProvider>
```

## Finish it

- `bun run flags release previewClips` once it is ready. It is on for everyone,
  except on a server whose owner chose otherwise.
- `bun run flags rm previewClips` once nobody needs the switch. The command lists
  the lines still naming the flag, and none of them compiles until it is taken
  out. What an owner chose is left in their settings, where nothing reads it.

A flag that no code asks for fails the tests, so one that is forgotten shows.

## How it works

`packages/client/src/api/flags/flags.json` is the one list. The TypeScript types
come straight from it, and `bun run flags` writes the server's enum,
`server/crates/kroma-domain/src/flags/declared.rs`, from it. A test fails when the
two differ: run `bun run flags sync` after a merge.

- **The choice** is one setting of the server, `flags`, that holds only what an
  owner changed. A version that does not know a flag leaves its choice alone, and a
  choice it cannot read counts as none, so an update and a return to the version
  before are both safe.
- **The answer** for an account is the `flags` of its `User`, which every sign-in
  and every session exchange carries.
- **A change** sends `flags.updated` to every open app, which then reads its account
  again. An app that was asleep compares what it holds with the `hello` of the
  socket it opens as it wakes.
- **A server that does not name a flag** is older than the feature. The app takes
  what the flag's stage says: released is on, beta is off. A released feature
  still copes with the `404` of a server that never had it.

## When to use one

For a feature a household may not want, or one that is not finished. Not for a
setting with a value, which is a line under **Server** > **General**, and not for a
right a person holds, which is a permission. A module has its own switch, its
installation.
