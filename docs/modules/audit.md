# Audit a module

`kroma audit` starts a module alone and lists what it attempted beside what
its `permissions` declare. Run it before you publish, so that what the module
does matches what an operator approves when they install it.

## Run the audit

In the module's folder, run it:

```bash
bun run kroma audit
```

It builds the component and starts it with no server beside it: the same
supervisor and component host the server uses, a network that records every
connection and lets none out, and a host that holds no library, no account and
no secret. Then it makes the module work, and prints what it attempted:

```
tv.acme.notes 1.2.0

Declared
  net.connect  {"purpose":"metadata","to":["api.example.org"]}

Connections attempted
  ok            metadata  api.example.org:443
  NOT DECLARED  telemetry  stats.example.org:443

1 attempt outside the declaration.
```

It exits with an error on anything `NOT DECLARED`: a connection no
`net.connect` entry covers, a program `run` does not name, or a file asked of
the host outside the folders the module holds. `--json` prints one JSON
document per module instead. In a repository that holds several modules, `bun run
kroma audit` with no folder audits them all, as the CI of
[kromatv/modules](https://github.com/kromatv/modules) does.

## Tell the audit what to ask

On its own, an audit runs every job the module declares, sends every event
topic it takes, and calls every method of every point the module answers. It
reads the methods from the `definesPoints` of the module that defines the
point, when that is the module itself or a module in the folder beside it. The
core's points are in no manifest. So their calls, and anything else the module
should be asked, go in an `audit.json` beside `module.json`:

```json
{
  "settings": { "indexerUrl": "https://indexer.example.org/api" },
  "requests": [
    { "path": "/search?q=dune" },
    { "method": "POST", "path": "/_port/embedder/embed_batch", "body": { "texts": ["dune"] } }
  ]
}
```

- `settings` are what the module finds set when it asks the host, and what a
  `setting:<key>` destination in `net.connect` resolves to.
- `requests` are made in order once the module is up, each a `GET` unless it
  names a method.

Nothing leaves the computer. The audit records every connection, then
refuses it, so a request that needs an answer from the network gets a refusal.
The attempt is what the audit is for.

An audit judges what the module did while it was driven. A path the requests
did not take is a path it did not see.

## Next steps

- [Module security](../module-security.md): each permission, and how the
  server enforces it.
- [Publish a module](publishing.md)
