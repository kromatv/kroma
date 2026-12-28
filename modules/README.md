# The modules have their own repository

The modules of KROMA (downloads, indexers, requests, VPN, imports, trailers and
the others) are in [kromatv/modules](https://github.com/kromatv/modules). Open
a pull request about a module there. How to write one is in
[docs/modules](../docs/modules/README.md).

`tv.kroma.trailers/clients.json` stays in this folder: the servers that have the
trailers module read it from this address, on `main`, every day. A change to it
belongs in both repositories.

Any other folder here is ignored by git. `bun run kroma create tv.acme.notes`
puts a module here on the crates and the packages of this checkout, to try a
change to the SDK before it is published
([how](../docs/modules/reference.md#inside-the-kroma-repository)).
