# Lights

Tells a house's automation what plays on each television, and in which room,
and dims the Hue lights of that room. The module hears the core's `viewing.*`
topics, plays the room's Hue rules, and sends each event, as JSON, to what the
admin set in its settings: a Home Assistant webhook, another webhook, and an
MQTT broker.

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

## Hue

The page pairs the Hue bridge of the server's house: found by an SSDP search,
or typed by its address, then paired once its button is pressed. The module
keeps the key the bridge's certificate showed and trusts that key alone from
then on, since no public authority signs a bridge's certificate. It needs a
server from 0.1.40, which lets a module pin a key.

A bridge in another home is reached through a television there. While KROMA
is open on a television that can make the request, **Reach the bridge from**
lists it: the admin chooses it, types the bridge's private address and pairs.
The television asks whoever is in front of the screen to allow the module
first, so a pairing that waits on that answer is tried again once allowed. The
module keeps the television with the bridge and reads the rooms through it. A
rule plays through the television that plays the title when it is open, and
through the one the bridge was paired through otherwise. The key pinned at
pairing refuses a bridge of another home either way. See
[`docs/modules/television-network.md`](../../docs/modules/television-network.md).

A rule says what a room's lights do at one moment of a title: recall one of
the bridge's scenes, or set a brightness, 0 for off, over some seconds. The
cinema rules are a set ready to use: 10% when the title starts, 40% on pause,
back to 10% when it resumes, a 30-second rise to 60% through the credits, and
full at the end. A television plays its room's rules, so it needs a room.

## MQTT

With **MQTT broker** set, such as `mqtt://homeassistant.local:1883`, each event
is also published to the broker, at most once and not retained, on a
connection opened for it. The topic is the **MQTT topic** setting followed by
the event (`kroma/started`, `kroma/paused`, and so on) and the payload is the
JSON above. A user name and a password are sent when they are set. The module
speaks MQTT 3.1.1 without TLS, so the broker belongs on the house's network.

In Home Assistant, the Mosquitto add-on is such a broker, and an automation
with an **MQTT** trigger on `kroma/+` takes the events, with
`trigger.payload_json.room` to choose the room.

## What it reaches

The module reaches the three hosts the admin typed (`setting:homeAssistantUrl`,
`setting:webhookUrl`, and `setting:mqttBroker` over TCP), the bridge on the
house's network on port 443 (`lan`), a bridge in a television's home through
that television (`throughTelevision`), and no other. It reads the title from the
core's `items` only when asked to, and keeps the rooms, the bridge and the
rules in its own database. A broker named in a setting needs a server from
0.1.40 too.

Layout: `server/` (the component, `kroma-lights`), `ui/` (the page),
`locales/` (its strings), `migrations/` (its database), `module.json`. See
[`modules/README.md`](../README.md).
