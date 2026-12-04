# Lights

Tells a house's automation what plays on each television, and in which room.
The module hears the core's `viewing.*` topics and posts each one, as JSON, to
the Home Assistant webhook and the other webhook the admin set in its settings.

```json
{
  "event": "paused",
  "device": { "id": "3f9a1c2e", "name": "Salon TV" },
  "room": "Salon",
  "kind": "movie",
  "home": true
}
```

- `event` is `started`, `paused` (once a pause has lasted three seconds),
  `resumed`, `credits`, `ended` (past the credits or the played threshold) or
  `stopped`. The page's test button sends `test`.
- `device` is the television: its id in the account's device list, and the
  name its player gave. `room` is the room the admin gave it on the module's
  page, or `null`.
- `kind` is `movie`, `episode` or `video`, and `home` whether the television is
  in the server's house.
- `title` is sent only when the admin turns on **Name the title**: the film,
  or the show of an episode.

In Home Assistant, an automation with a **Webhook** trigger takes the events;
`trigger.json.event` and `trigger.json.room` choose what to do. Its address,
`http://homeassistant.local:8123/api/webhook/<id>`, goes in the module's
**Home Assistant webhook** setting. The id is the secret, so the setting is
masked.

The module reaches the two hosts the admin typed and no other
(`setting:homeAssistantUrl`, `setting:webhookUrl`), reads the title from the
core's `items` only when asked to, and keeps the rooms in its own database.
Hue scenes and MQTT come next.

Layout: `server/` (the component, `kroma-lights`), `ui/` (the page),
`locales/` (its strings), `migrations/` (its database), `module.json`. See
[`modules/README.md`](../README.md).
