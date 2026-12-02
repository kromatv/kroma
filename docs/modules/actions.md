# Add an action to a title

An action is an entry a module adds to the menu of a movie, a show or an
episode. The app draws it the same way on the web, the TV and the phone, and
runs it by calling one of the module's routes. The module writes no page for
it. `module.json` declares the entry, and a route answers it.

## Before you begin

- A module with a component, such as the one
  [Write your first module](first-module.md) creates. An action needs no page.
- [Add routes and call them from the page](routes.md). An action's route is
  an ordinary one.

## Declare the action

1. In `module.json`, list the action under `ui`, in `title.actions` for the
   menu of a movie or a show, or in `episode.actions` for the menu of one
   episode. One slot takes as many actions as the module needs:

   ```json
   "engines": { "server": ">=0.1.40" },
   "ui": {
     "title.actions": [
       {
         "id": "find-subtitles",
         "label": "actions.findSubtitles",
         "icon": "subtitles",
         "when": { "kind": ["movie", "episode"] },
         "requires": "settings.manage",
         "call": "/actions/find-subtitles"
       }
     ]
   }
   ```

   | Field | What it holds |
   | --- | --- |
   | `id` | the action's name, in kebab-case, unique across the module's `ui` |
   | `label` | the menu text, as a key in the module's `locales/<code>.json` |
   | `icon` | a kit icon name; optional. A name the app does not know draws the puzzle icon |
   | `when.kind` | the titles it is offered on: `movie`, `show`, `episode`. Absent, every kind |
   | `requires` | the permission a viewer needs to see and run it, such as `settings.manage`. Absent, everyone may |
   | `call` | the route the server calls, as a path from the module's root, starting with `/`, with no query and no `..` |

2. Add the label to `locales/en.json`, and to every other catalog the module
   ships, with any message the route answers:

   ```json
   "actions.findSubtitles": "Find subtitles",
   "actions.found": "Subtitles found: {count}"
   ```

3. Run `kroma check`. It refuses an action with no `label` or no `call`, a
   `call` outside the module, an action's field on a panel entry, and a label
   `locales/en.json` lacks.

A server that predates actions ignores the entry.

## Answer the call

The route takes an `ActionCall` and answers an `ActionResult`, both from
`kroma::ui`. Mount it in `routes![..]` like any other:

```rust
use kroma::prelude::*;
use kroma::ui::{ActionCall, ActionResult};

#[kroma::post("/actions/find-subtitles")]
async fn find_subtitles(ctx: Ctx, user: User, call: ActionCall) -> Result<ActionResult> {
    let found = search(&call.id).await?;
    Ok(ActionResult::notice("actions.found").with("count", found.len()))
}
```

`ActionCall` names the title and the menu. `kind` is a `TitleKind`, movie,
show or episode. `id` is an item id for a movie or an episode, and a show id
for a show. `slot` is the menu the viewer chose the action from. The server forwards the
viewer's own session, so `User` is the person who chose the action.

The server checks what `module.json` says before it calls the route. It runs
the action only for a viewer who holds `requires`, on a title they can see, of
a kind `when.kind` allows. The route need not repeat those checks.

The route answers one of three results:

| Result | What the viewer gets |
| --- | --- |
| `ActionResult::notice(key)` | the message `key` names, in their language; `.with(name, value)` fills `{name}` in it |
| `ActionResult::open(path)` | the web app opens `path`, a page of the web app; the TV and phone apps, which have no such page, say the action is done |
| `ActionResult::refresh()` | the title's page reloads on the web and the phone; the TV app says the action is done |

A route that fails, takes longer than 10 seconds or answers anything else
reaches the viewer as an error.

## How the app finds and runs actions

An app asks `GET /api/ui/actions` once per session. The server answers every
action the viewer may run, from every running module, with its label already
in the viewer's language; the app picks the ones for the menu and the title it
draws. Choosing one posts the title to `POST /api/ui/actions/<module>/<id>`,
and the server calls the module's route. On a title's page, the actions come
in the More menu after the app's own entries, in the order the server lists
them: before Manage on the web, last on the TV and the phone. The server lists
first the modules an admin moved up under Admin → Modules → Places, then the
others, and leaves out a module the admin hid from that menu. The phone also
offers an episode's actions on that episode's page.

## Next steps

- [Translate a module](strings.md)
- [Test a module](testing.md)
