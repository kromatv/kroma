# __NAME__

A KROMA module (`__ID__`).

```bash
__KROMA__ login http://localhost:4040   # once, an account with settings.manage
__KROMA__ dev__HERE__   # build, install, rebuild on every save
__KROMA__ check__HERE__   # manifest, types, clippy
__KROMA__ build__HERE__   # dist/modules/__ID__.kmod
```

Layout: `module.json` is the manifest, `ui/` the page a KROMA client renders,
`server/` the component the server runs, `locales/` the strings. See
https://github.com/kromatv/kroma/blob/main/modules/README.md.
