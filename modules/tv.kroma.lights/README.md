# Lights

Tells each account's home automation what plays on its televisions, and in
which room, and dims the Hue lights of that room. Everything is the
account's own: its televisions and their rooms, its Hue bridge and rules, its
webhooks. The module hears the core's `viewing.*` topics, finds whose viewing
it is, plays that account's rules for the room, and sends the event, as JSON,
to what that account set on the **Lights** page under **Your space**: a Home
Assistant webhook, another webhook, and an MQTT broker.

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
  name its player gave. `room` is the room the account gave it on the page,
  or `null`.
- `kind` is `movie`, `episode` or `video`, and `home` whether the television is
  in the server's house.
- `title` is sent only when the account turns on **Name the title**: the
  film, or the show of an episode.

In Home Assistant, an automation with a **Webhook** trigger takes the events;
`trigger.json.event` and `trigger.json.room` choose what to do. Its address
goes in **Home Assistant webhook**; the id in it is the secret.

## The server's network

The server may not be in the home of every account it serves. So the
server's own network (the SSDP search, a bridge paired from the server, a
webhook on a private address, the MQTT broker) is offered only to an account
that manages the server's settings, the one that knows where it stands. Any
other account reaches its bridge through one of its own televisions, and its
webhooks must have a public address, such as the one Home Assistant Cloud
gives (`https://hooks.nabu.casa/...`): the module sends them through a fetch
that refuses any address that is not public.

A server that ran an earlier version kept one bridge and one set of rules for
the whole server. The first account that manages the server and opens the
page takes them as its own. The webhooks and the broker that were set in the
module's settings are not carried over: each account sets its own on the
page.

## Hue

Each account pairs the Hue bridge of its own home: found by an SSDP search or
typed by its address on the server's network, or through one of its
televisions, then paired once its button is pressed. The module
keeps the key the bridge's certificate showed and trusts that key alone from
then on, since no public authority signs a bridge's certificate. It needs a
server from 0.1.40, which lets a module pin a key.

A bridge in another home is reached through a television there. While KROMA
is open on one of the account's televisions that can make the request,
**Reach the bridge from** lists it: the account chooses it, types the
bridge's private address and pairs. A television another account signs in is
never offered and never asked.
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

The page takes an account through three steps: pair the bridge, give each
television a room, then choose what the lights of each room do. Each room
lists the six moments of a title with what its lights do at each; setting a
moment on the page replaces what it did, and a room with no rule yet is
offered the cinema rules.

## MQTT

For an account that manages the server, with **MQTT broker** set, such as `mqtt://homeassistant.local:1883`, each event
is also published to the broker, at most once and not retained, on a
connection opened for it. The topic is the **MQTT topic** setting followed by
the event (`kroma/started`, `kroma/paused`, and so on) and the payload is the
JSON above. A user name and a password are sent when they are set; the page
never shows the password again. The module
speaks MQTT 3.1.1 without TLS, so the broker belongs on the house's network.

In Home Assistant, the Mosquitto add-on is such a broker, and an automation
with an **MQTT** trigger on `kroma/+` takes the events, with
`trigger.payload_json.room` to choose the room.

## What it reaches

The module reaches webhooks on public addresses for any account and on the
house's network for an account that manages the server (`public`, `lan`), the
bridge on the house's network on port 443 (`lan`), a broker on the house's
network over TCP, a bridge in a television's home through that television
(`throughTelevision`), and no other. It reads the title from the core's
`items` only when asked to, and keeps the rooms, the bridges, the rules and
each account's destinations in its own database. It needs a server from
0.1.40, which says whose viewing it is and which televisions an account signs
in.

Layout: `server/` (the component, `kroma-lights`), `ui/` (the page),
`locales/` (its strings), `migrations/` (its database), `module.json`. See
[`modules/README.md`](../README.md).
