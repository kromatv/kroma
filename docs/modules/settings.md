# Add settings to a module

A module that needs something from the admin, such as an API key or a limit,
declares it in `module.json`. The host draws the form on the module's page in
**Admin** > **Modules**, keeps the values, and hands them to the module, which
writes no page for it. This guide declares settings, reads them, and reaches
the core's own settings.

## Declare the settings

In `module.json`, list each setting under `config`:

```json
"config": [
  { "key": "limit", "label": "settings.limit", "help": "settings.limitHelp",
    "type": "number", "default": "10", "min": 1, "max": 50 },
  { "key": "mode", "label": "settings.mode", "type": "select",
    "options": ["fast", "slow"], "default": "fast" },
  { "key": "apiKey", "label": "settings.apiKey", "type": "string", "secret": true }
]
```

- `key` is a lowercase letter, then letters and digits, and appears once. The
  server keeps the value under `<module id>/<key>`.
- `label` and `help` are keys of the module's `locales/`. The server words them
  in the admin's language, so a module with no page still gets a translated
  form.
- `type` is `string`, `number`, `bool` or `select`. A select lists its
  `options`. Only a number takes `min` and `max`.
- `default` is a string whatever the type (`"10"`, `"true"`), so that a server
  from before module settings still reads the manifest. It must read as its
  type, and fall within its bounds or options.
- `secret` is for a string. The form masks it, the admin API never sends it
  back, and saving the form with the field empty keeps the saved value. A
  secret has no default, since the manifest is public.

`kroma check` and the server's install both refuse a `config` that breaks one
of these rules, and name the setting.

## Read them

Read the module's values, defaults applied and secrets included, into a struct
of your own:

```rust
use kroma::prelude::*;

#[derive(Deserialize, Default)]
#[serde(default, rename_all = "camelCase")]
struct Settings {
    limit: Option<u32>,
    mode: Option<String>,
    api_key: Option<String>,
}

#[kroma::get("/limits", requires = "settings.manage")]
pub async fn limits(ctx: Ctx) -> Result<u32> {
    let settings: Settings = ctx.settings().await?;
    Ok(settings.limit.unwrap_or(10))
}
```

`ctx.settings` asks the core on every call, so the call after a save sees the
new value. Read once per request, and not in a loop. A setting with neither a
saved value nor a default is absent, which is why every field above is an
`Option` under `#[serde(default)]`. A server from before module settings
answers none, and the struct holds its defaults.

In a test, the settings start at the defaults `module.json` gives them, and
`TestApp::with_settings` saves others: see
[Give a test its settings](testing.md#give-a-test-its-settings).

`kroma::host::config::read` reads the same for code with no `Ctx`. It blocks,
so an async caller wraps it in `kroma::blocking`. It is also the only way with
an SDK before 0.1.41.

A module reaches its own values and no other module's: the core knows the
module by the token the host puts on the call, and refuses a
`<module id>/<key>` to every module that asks for a core setting by that name.
Uninstalling a module deletes its values.

## Let the operator name where the module connects

A module that calls an address only the operator knows, such as a webhook or
a device on the house's network, takes it from one of its settings and names
that setting in `net.connect`:

```json
"config": [
  { "key": "webhookUrl", "label": "settings.webhookUrl", "type": "string", "secret": true }
],
"permissions": {
  "net": { "connect": [{ "purpose": "webhook", "to": ["setting:webhookUrl"] }] }
}
```

`setting:webhookUrl` covers the host of the URL the admin saved, and no other.
The module cannot widen it: it reads its settings and never writes them. The
same destination also reads a core setting by that name, as
[module security](../module-security.md) describes.

## Reach a core setting

A module may also read and write the server's own settings, and only the ones
its manifest names:

```json
"settings": {
  "read": ["vpnLocalPort", "vpnWgConfig"],
  "write": ["vpnLocalPort", "vpnWgConfig"]
}
```

Read them with `ctx.setting_str(key, default)`, `ctx.setting_bool` and
`ctx.setting_i64`, and write them with `ctx.set_settings(patch)`. There is no
namespace of the module's own that skips the list: every key it touches is a
core key, so every one is on it.

- A read declaration is not a write declaration, and a module that declares no
  `settings` reaches none.
- The core refuses a key that is not declared with a `403` whose error names
  the key and what to add, such as `settings.read: "smtpHost" is not declared;
  add it to settings.read in module.json`, and writes the refusal to the
  module's log, once each time the module starts. The read then answers the
  default you passed, and the core refuses a whole patch that names one
  undeclared key.
- Some keys are the core's alone, and the core refuses them even when declared: the mail
  server and its password, the LLM endpoint, providers and API key, the push
  keys, the key that signs a media ticket,
  the registry list, the library and download folders, every module's state,
  and the identities the server makes for itself, its signing key among them.
- For a vendor credential the operator configured, ask `ctx.secret(name)`. A
  credential the module itself uses, such as the WireGuard configuration the
  VPN module brings up, is an ordinary declared key.
- An update that adds a key to `settings.read` or `settings.write` asks for
  more, like one that widens `permissions`: no automatic update takes it, and
  the operator accepts it in the install plan.
- Only a module the official registry ships, or one you upload with
  `kroma dev`, may declare a write of `remoteUrl`, the address the server's
  account links lead to, of `remoteDirectAddress`, the public address apps are
  offered, or of `remoteRelay`, the relays it is reached through. Any other one
  does not install.

## Next steps

- [Translate a module](strings.md), for the labels of the form.
- [Run jobs and react to events](jobs-and-events.md)
