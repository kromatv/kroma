# Reach a device in a television's home

A module runs on the server, and the server reaches only its own network. A
device in another home, such as the lights bridge of a house where a
television watches from far away, is out of its reach. That television can
reach it: a module asks a signed-in television to make an HTTPS request on its
own network, and gets back what the device answered.

## Declare it

In `module.json`, ask for it under `permissions.net`:

```json
"permissions": {
  "net": { "throughTelevision": true }
}
```

The install dialog shows it as extended access, and an update that adds it
asks the admin again. Without it, the host answers `403` with the failure
`undeclared`.

## Find the televisions

`ctx.lan_televisions()` lists the device ids of the televisions listening now.
A television listens while its app is open and signed in, on a device that can
make the request. The id is the one a viewing event names, so a module that
hears `viewing.started` knows which television to ask.

`ctx.lan_televisions_of(&user.id)` lists only the ones that account signs in.
A module that keeps something per account, such as the lights of each
person's home, offers those and no other, so one account never reaches the
network of another's home. A server from 0.1.40 answers it; on an older one
it lists none.

## Make the request

```rust
use kroma::host::{LanFailure, PinnedRequest};

let request = PinnedRequest {
    url: format!("https://192.168.1.20/clip/v2/resource/grouped_light/{light}"),
    method: "PUT".into(),
    headers: [("hue-application-key".into(), bridge.app_key.clone())].into(),
    body: Some(r#"{"on":{"on":true}}"#.into()),
    key: Some(bridge.key.clone()),
};
match ctx.lan_request(&viewing.device_id, &request) {
    Ok(answer) => { /* answer.status, answer.body, answer.key */ }
    Err(LanFailure::OtherKey) => { /* the device is not the one paired */ }
    Err(failure) => { /* absent, busy, silent, unreachable, declined, refused */ }
}
```

- The address is a private or link-local IPv4 address, over HTTPS, with
  `GET`, `PUT`, `POST` or `DELETE` and a body of at most 64 KiB. The host
  refuses anything else before a television sees it.
- `headers` carries what the device asks for, such as its key: at most 16,
  each value at most 1 KiB of printable text, and none of those the
  connection owns (`Host`, `Content-Length`, `Transfer-Encoding`,
  `Connection` and the like). A body goes as JSON unless `Content-Type` says
  otherwise.
- A device on a home network signs its own certificate, so the request trusts
  the key it carries rather than an authority. `key` is `sha256//` and the
  base64 SHA-256 of the certificate's SubjectPublicKeyInfo, the form
  `kroma::http::PeerKey` holds and a fetch from the server pins. With a key,
  a device that shows another is refused before anything is sent. With none,
  any key is accepted and `answer.key` names it, so the module keeps it and
  pins it from then on.
- The call waits up to 12 seconds. A television answers at most two requests
  at once.

## What the host keeps

The request goes down the one event socket of that television, never to
another device of the same account. It names the module that asked, so the
television can ask the person in front of it before it sends anything. The server logs each request with the
module, the television, the method and the address, and never the path or
the headers, where a device's credentials travel.
