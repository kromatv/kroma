# Notify people

A module tells people through the server's inbox, never one of its own. The
inbox delivers to every device a person reads it on, in their language, and
lets them mute what they do not want. This guide declares a kind of
notification, sends it, gives it buttons, and settles it.

## Declare the notification

1. In `module.json`, declare each kind the module sends, under the module's
   own id:

   ```json
   "notifications": [
     {
       "type": "tv.acme.notes/note.added",
       "category": "media",
       "push": false,
       "titleKey": "notifications.added.title",
       "bodyKey": "notifications.added.body"
     }
   ]
   ```

2. Add the wording to `locales/en.json`, and to every other catalog the module
   ships:

   ```json
   "notifications.added.title": "A note on {title}",
   "notifications.added.body": "Someone wrote a note about {title}."
   ```

- `type` is `<module id>/<name>`, and it is what a reader mutes in their
  settings. The host answers `403` to a type the module did not declare, and
  `kroma check` refuses one outside the module's id.
- `category` is `requests`, `media`, `reports`, `downloads` or `system`. The
  type is listed under it, and follows the reader's switch for it until they
  set the type on its own.
- `push` is true unless it says `false`, which keeps the type off a reader's
  devices until they turn it on.
- `labelKey` names the type in the reader's settings. Without it, the title
  names it, which suits a title with no `{param}` in it.

The server renders every key in the reader's language, from the module's
catalog first, then the core's. `kroma check` refuses a key that a catalog the
module ships has no words for.

## Send it

Send it by type, with the audience and the parameters its wording names. The
host fills in the category and the keys from the declaration:

```rust
use kroma::host::{Audience, NotificationSpec, NotificationSubject};

ctx.notify(
    &Audience::permission(Permission::LibraryManage),
    &NotificationSpec::declared("tv.acme.notes/note.added")
        .param("title", &item)
        .subject(NotificationSubject::new("tv.acme.notes/item", &item)),
);
```

- `subject` says what the notification is about. A repeat about the same
  subject folds into the one the reader already has. `group_key` names another
  way to fold, and `dedupe_key` drops a repeat the reader still holds.
- `image` is a picture this server serves, under `/api/images/`, or a poster
  from the metadata provider. The host drops any other address before the
  notification is stored, because every reader's device would fetch it.
- `link`, and the `href` of a `link` action, is a path in the app, such as
  `/requests/<id>`: one leading `/`, no host and no scheme. The host drops any
  other link, and any `link` action that has one, before the notification is
  stored.
- `expires_at` is when the notification stops asking anything, in epoch
  milliseconds. Past it the row reads as settled, its buttons go, and a
  notification sent already expired reaches nobody.
- `interruption` is how loudly it may break in: `Interruption::Passive` lands
  without a sound, `Active` (the default) is a banner, and `TimeSensitive`, for
  what is worth nothing a few minutes later, rings through a phone's focus
  modes where the reader allows it.

## Give it buttons

A button says one of the common verbs: `Open`, `Watch`, `Join`, `Accept`,
`Approve`, `Retry`, `Decline`, `Deny`, `Later` or `Dismiss`. The verb gives the
button its words in every language, its look, and its name, so it shows on a
phone's banner with no new app release:

```rust
use kroma::host::{ActionSpec, ActionVerb};

let room = format!("/together/{id}");
let decline = format!("/api/module/tv.acme.rooms/rooms/{id}/decline");
NotificationSpec::declared("tv.acme.rooms/room.invite")
    .action(ActionSpec::says(ActionVerb::Join, room))
    .action(ActionSpec::says(ActionVerb::Later, decline));
```

- `Open`, `Watch` and `Join` go somewhere: their `href` is a path in the app,
  and pressing one opens the app there.
- Every other verb answers from where the reader is, without opening anything:
  its `href` is a route the server `POST`s to with the reader's own session,
  with no body. It must be a request review (`/api/requests/<id>/approve` or
  `/deny`) or a route under the module's own `/api/module/<its id>/`. The host
  answers `403` to any other.
- Once that route answers `2xx`, the notification settles for the reader who
  pressed, and every screen of theirs shows it. A route that refuses leaves it
  as it was, and the reader sees the refusal.
- A phone shows banner buttons for the first two buttons, when both say a verb.
  A button with words of its own (`label_key`) still works in the inbox and on
  the web, but not on a phone's banner.

## Settle it

When what a notification is about is done, settle every notification of the
module about that subject, for every reader:

```rust
use kroma::host::{NotificationEvent, NotificationSubject};

let subject = NotificationSubject::new("tv.acme.notes/item", &item);
ctx.resolve_notifications(&subject, NotificationEvent::Custom, None);
```

The last argument names who settled it, when a person did.

When one reader answered somewhere else, such as by joining the room from
another device, settle only theirs:

```rust
use kroma::host::NotificationSettle;

ctx.settle_notifications(&NotificationSettle::of(&user, subject, NotificationEvent::Custom));
```

`NotificationSpec::custom` still takes literal text, for a module built before
declared types. Every reader then gets those words, whatever their language.

## Next steps

- [Translate a module](strings.md)
- [Test a module](testing.md): `app.host().notifications()` lists what a
  route sent.
