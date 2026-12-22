# @kromatv/plus

The Cloudflare Worker at `plus.kroma.tv`. It knows which server holds a KROMA+
licence, signs the pass a relay lets that server in with, adds up what each
licence used, and says when to slow one down or stop it.

What it stores, what a server and a relay send it, and what none of them may
learn is in [`docs/kroma-plus.md`](../../docs/kroma-plus.md). That document is
the contract; this one is how to run the thing.

## Routes

| Route | Who calls it | Answers |
|---|---|---|
| `POST /v1/server` | a KROMA server, signed with its own key | a pass, its licence, or a new licence key |
| `POST /v1/relay/usage` | a relay listed in `RELAYS`, signed with its own key | how fast each licence it reported goes from now on |
| `GET /operator` | the person who runs the service, through Cloudflare Access | every licence with its traffic, and the forms that give, slow, block or re-key one |
| `GET /health` | anyone | whether the database answers and a pass can be signed |

A nightly cron deletes the traffic of the months before last, and the reports
and moves that no longer count.

## The files

- `worker/plans.ts` is what each plan includes.
- `worker/standing.ts` is every rule that slows or stops a licence, with no
  database under it.
- `worker/servers.ts` answers a server, `worker/relays.ts` a relay.
- `worker/store.ts` is every SQL statement. The tests run them, and the
  migrations, on a real SQLite.
- `worker/operator/` is the page behind Cloudflare Access. It is drawn on the
  server, runs no script and loads nothing.
- `worker/identity.ts` builds the signed bytes `server/crates/kroma-pass` builds
  in Rust. Both are tested with that crate's `vectors.json`.

## Deploying

Once:

```bash
cd packages/plus
bunx wrangler d1 create kroma-plus --location weur   # paste the id into worker/wrangler.jsonc
bun run migrate
bun scripts/new-seed.ts | bunx wrangler secret put PASS_SEED --config worker/wrangler.jsonc
```

`new-seed.ts` prints the matching public key on its error output. Every relay is
configured with it. A new seed ends every pass within a day, so give the relays
both public keys first and change the seed after.

Then, for each change:

```bash
bun run migrate
bun run deploy
```

A relay is heard once its name and its public key are in `RELAYS`.

## The operator's page

`/operator` answers 503 until it is told who may open it. Once, in the
Cloudflare dashboard, add a self-hosted Access application on `plus.kroma.tv`,
path `/operator`, with a policy naming the emails that get in. Then:

```bash
bunx wrangler secret put ACCESS_TEAM_DOMAIN --config worker/wrangler.jsonc   # <team>.cloudflareaccess.com
bunx wrangler secret put ACCESS_AUD --config worker/wrangler.jsonc           # the application's AUD tag
bunx wrangler secret put ADMIN_EMAILS --config worker/wrangler.jsonc         # comma separated
```

The Worker checks the assertion Access signs, and that it names one of those
emails, on every request.

## Giving a licence

The operator's page gives one. Without it, `scripts/grant.ts` prints a new licence key on its error output and the
statement that stores it on its output:

```bash
bunx wrangler d1 execute kroma-plus --remote --config worker/wrangler.jsonc \
  --command "$(bun scripts/grant.ts --plan unlimited --note 'for life')"
```

`--plan` is any plan of `worker/plans.ts`, and `--until 2028-01-31` gives it an
end. The key is shown once and stored as a hash.
