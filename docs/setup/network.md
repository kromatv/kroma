# HTTPS, reverse proxies and remote access

On your home network, KROMA answers on plain HTTP, port `4040`, and needs no
setup. This page is for the rest: watching from outside your home, putting
KROMA behind your own domain name, and turning on HTTPS.

## Watch from outside your home

Your phone on mobile data, or a TV at a friend's place, cannot reach an
address such as `192.168.1.50`. To reach KROMA from the internet, choose one of
these:

| Way | Needs | Good for |
| --- | --- | --- |
| [A port on your router](#through-a-port-on-your-router) | a router that allows UPnP, a public IPv4 address | the fastest way: nothing between your device and the server |
| [KROMA+](#with-kroma) | a KROMA+ licence, paid by the year or by the month | when you want nothing to set up: KROMA opens a port when your router lets it, and the relay does the rest |
| [Your own reverse proxy](#behind-your-own-reverse-proxy) | a domain name, a reverse proxy such as Caddy or nginx, port 443 open on your router | people who already run one |
| A VPN to your home, such as WireGuard or Tailscale | the VPN app on each device | people who do not want KROMA on the internet at all |

> [!WARNING]
> Do not forward port `4040` from your router to KROMA. Plain HTTP sends your
> password and your session in clear text across the internet. Use one of the
> ways above, which all encrypt the connection.

### Through a port on your router

The **Remote access** module can ask your router to forward an HTTPS port to the
server, over UPnP. Your devices then reach the server with nothing in
between, which is the fastest way to watch from outside.

1. Open **Server** > **Modules** and install **Remote access**.
2. Allow UPnP in your router's settings. Many routers allow it by default.
3. Open **Server** > **Remote access**, and under **Direct connection (UPnP)**
   turn on **Open a port on my router**.

KROMA 0.1.40 and earlier also need **HTTPS (self-signed)** turned on in **Server** >
**Network** > **Settings**, and a restart.

KROMA shows **Looking for your router…** first. Some routers only announce
themselves every few minutes, so this can take up to ten minutes. It then gets a
certificate for your public address, and shows **Apps connect directly** with
that address, such as `https://203.0.113.7`. KROMA renews the forward and the
certificate while it runs, and closes the port when you turn the option off.

An app that already reaches your server at another public address, a KROMA+
address or your own domain, moves to this one by itself, videos included. It goes
back to the first when this one stops answering. Very far from home, an app keeps
the first address when that is the better way. In an app that has no public
address, enter this one. Your internet provider may change it from time to time.
An app that also has the other address finds the new one through it.

| KROMA shows | What to do |
| --- | --- |
| **HTTPS is off** | On KROMA 0.1.40 or earlier, turn on HTTPS as above. On a later version, another program uses the HTTPS port: choose another **HTTPS port** in **Server** > **Network** > **Settings**. KROMA never opens its plain HTTP port. |
| **No router found** | Turn on UPnP in your router's settings. |
| **Port open** | Your router did not give KROMA port `443`, the only one a certificate can be checked on, often because another device has it. Apps cannot use this address. Delete that rule on the router, and KROMA takes the port within 15 minutes. |
| **No certificate** | The reason is shown below the status, and KROMA tries again by itself. Check that your internet provider does not block port `443`. |
| **Port already in use** | Your router forwards this port to another device. Change **HTTPS port** in **Server** > **Network** > **Settings**, or delete that rule on the router. |
| **Refused by your router** | The router's reason is shown below the status. Look for a UPnP or port forwarding option in its settings. |
| **Router out of reach** | KROMA tries again by itself. Check that the router is on. |

If KROMA also warns that your router's address is not public, another router
or your internet provider stands in front of yours. The port is open on your
router, but nothing from the internet reaches it. Use [KROMA+](#with-kroma) or a
VPN instead.

> [!NOTE]
> The certificate is free and comes from [Let's Encrypt](https://letsencrypt.org).
> Turning the option on accepts its
> [terms of service](https://letsencrypt.org/repository/). Your public address
> then appears in public certificate logs, and everyone with an account on your
> server can see it. If you turned on HTTPS for your home network,
> `https://192.168.1.50:4443` keeps the certificate KROMA makes itself.

### With KROMA+

KROMA+ is a licence for KROMA's own relay, paid by the year or by the month. Your
server connects to the relay, and your apps reach the server through it, so there
is no port to open and no domain to buy. The connection is encrypted between the
app and your server: the relay carries it without being able to read it. Everything
else in KROMA stays free, the direct connection above included.

The relay is the backup. When you buy a plan or enter a licence, KROMA also turns on
the [direct connection](#through-a-port-on-your-router): it asks your router to open a
port, and if that works, your apps reach the server with nothing in between. If your
router says no, everything goes through the relay, and you have nothing to do.

With a direct connection, your home's public address appears in public certificate
logs, and everyone with an account on your server can see it. To use the relay only,
turn off **Connect directly when possible** before you pay or enter the licence, or
**Open a port on my router** at any time.

KROMA+ needs KROMA 0.1.40 or later on the server.

1. Open **Server** > **Modules** and install **Remote access**.
2. Open **Server** > **Remote access**. Under **KROMA+**, select **See the
   plans**, choose **By the year** or **By the month**, then select the price of a
   plan. The payment page opens in your browser.
3. Pay, then come back to KROMA. The licence appears by itself.
4. Under **Address of this server**, wait for **Reachable**, usually less than a
   minute. Copy the address, open it in a browser or enter it in the apps, and
   give it to the people you share your server with.
5. The address starts with letters nobody can remember. To replace them, select
   **Choose a name**, enter one, for example `max`, and select **Save**.

Choose the name before you share the address. The old address stops working, so
everyone signs in again at the new one. Anyone can see the name, because
certificates are listed in public. You can change it 3 times in 30 days. It stays
with the licence when you move it to another server, and a name you give up stays
closed to everyone else for a year.

If you own a domain, the server can answer at it too, for example at
`films.example.com`. Choose the server's name first if you want one: when the name
changes, the domain has to point to the new address and be attached again.

1. Select **Attach a domain** and enter the subdomain.
2. Where you manage your domain, add a CNAME record with the name and the target
   the window shows. At Cloudflare, set the record to **DNS only**: with the
   proxy on, KROMA cannot see where it points.
3. Come back to KROMA and select **Save**. A new record can take up to an hour to
   show. If KROMA says that the domain does not point to your server yet, save
   again later.
4. Under **Your own domain**, wait for **Reachable**.

The first address keeps working, so nobody has to sign in again.

Once KROMA+ has relays in more than one country, **Relay location** appears under
the address. On **Automatic**, your server goes through the relay it reaches
fastest. Choose another one if it works better for the people you share with. The
address stays the same, and nobody who is watching is interrupted.

The plans name the countries KROMA+ is sold in. An order with a billing address
anywhere else is refunded in full, and no licence appears.

If you already have a licence, enter its key in **Licence key** and select **Use
this licence** instead.

To change plan, to go from the year to the month or back, or to cancel, select
**Manage the subscription**. A change starts at once, and what is left of your last
payment is taken off the new price. After you cancel, the licence runs until the
last day you paid for.

A plan includes an amount of traffic a month and a top speed, shared by everyone
who watches through the relay. The number of accounts on your server does not
matter. The page shows how much traffic is used, and whether apps can connect
directly. What you watch at home, or over a direct connection, does not count.

| KROMA shows | What it means |
| --- | --- |
| **Active** | The licence is paid. |
| **Slowed down** | This month's traffic is used up. The relay still works, at 4 Mb/s, until the first of the next month. |
| **Blocked** | KROMA stopped the relay for this server. The reason is shown below the status. |
| **Ended** | The licence was cancelled, paid back or not renewed. When a renewal cannot be paid, the relay goes on for 14 days first. |

The address has a state of its own:

| KROMA shows | What it means |
| --- | --- |
| **Reachable** | The address works from anywhere. |
| **Getting the certificate…** | Let's Encrypt is checking the address, which happens the first time and after a new name. |
| **No certificate** | Let's Encrypt did not issue one, and the reason is shown below. KROMA keeps trying. |
| **Relay out of reach** | Your server cannot connect to the relay. Check its internet connection, and that its firewall lets it connect out. |
| **Refused by the relay** | The relay does not accept the licence right now, or has no room left. KROMA keeps trying. |

If it says **Reachable** and one person still cannot open it, their Wi-Fi may
[block the address](troubleshooting.md#kroma-works-on-mobile-data-but-not-on-one-wi-fi).

A licence works on one server at a time. To move it, select **Stop using it
here**, keep the key KROMA shows, and enter that key on the other server. Select
**Get a licence key** now and keep it safe if you want to be able to move the
licence after this server breaks down.

If you lose the key of a licence you bought, open
[kroma.tv/plus/recover](https://kroma.tv/plus/recover) and enter the email
address you paid with. KROMA sends a link that makes a new key, once and within
an hour. The old key stops working.

> [!NOTE]
> The licence service receives how much data went through the relay each day and how
> long your server waits for each relay, never who watches or what. [Privacy](https://kroma.tv/privacy) says what it keeps
> and for how long.

### Replace the Cloudflare Tunnel

The **Remote access** module used to run a Cloudflare Tunnel. KROMA no longer
offers it to a server that has none, because Cloudflare's Free, Pro and Business
plans
[do not allow video](https://developers.cloudflare.com/fundamentals/reference/policies-compliances/delivering-videos-with-cloudflare/)
through it. If your server already has one, it keeps working until a later
version of KROMA removes it. Its settings are at the bottom of **Server** >
**Remote access**.

1. Set up [a port on your router](#through-a-port-on-your-router) or
   [KROMA+](#with-kroma).
2. Enter the new address in the apps you use away from home, and check that a
   video plays.
3. If **Custom URL** holds the tunnel's address, replace it with the new one and
   select **Save**.
4. Under **Managed connector (Cloudflare Tunnel)**, turn off **Enable remote
   access**.

### Behind your own reverse proxy

Point the proxy at `http://SERVER_IP:4040`. Then tell KROMA its public
address, so that the links it sends, such as password resets and TV sign-in
links, use it: set **Custom URL** in **Server** > **Remote access**, or
set `KROMA_WEB_URL`, which invitation links use too.

KROMA reads the visitor's real address from `X-Forwarded-For` only when the
request comes from a proxy it trusts. A proxy on the same computer is always
trusted, unless KROMA runs in Docker: a proxy on the host then reaches the
container through Docker's network, like a proxy anywhere else. Such a proxy,
in another container or on another machine, must be named:

```bash
KROMA_TRUSTED_PROXIES="172.18.0.0/16"
```

Use the proxy's own address, or the range of its Docker network. Separate
several with commas.

> [!IMPORTANT]
> Without this setting, KROMA sees every visitor as the proxy. Two things then
> break: TV sign-in from a phone treats everyone as one network, and the
> protection against password guessing counts everyone as one visitor. Name
> only the proxy: any address in the list can claim to be anyone. Named or not,
> create the owner account at the server's own address, not through the proxy.

The proxy must add the visitor's address to the end of `X-Forwarded-For`, not
replace the header. Caddy and Traefik do this by default. In nginx:

```nginx
proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
```

KROMA also reads `CF-Connecting-IP`, from Cloudflare, when no
`X-Forwarded-For` header came with the request.

If you choose the TLS versions your proxy accepts, keep TLS 1.2 in the list.
Samsung TVs from 2017 to 2020 cannot use TLS 1.3, and cannot reach a proxy
that accepts only TLS 1.3.

### Over IPv6

With IPv6, the computer that runs KROMA has a public address of its own, so
your router has no port to forward. Most routers still block connections that
come from the internet. Allow them in the router's IPv6 firewall, for the
address of that computer only.

IPv6 does not replace HTTPS. Keep a reverse proxy in front of KROMA and allow
port `443` to it, never port `4040`. In the DNS of your domain name, add an
`AAAA` record with the IPv6 address of the proxy.

A device reaches this address only from a network that has IPv6 too. Most
mobile networks do. Many office and hotel networks do not.

KROMA itself listens on IPv4. A reverse proxy on the same computer needs
nothing more, because it reaches KROMA at `http://127.0.0.1:4040`. To make
KROMA also answer on IPv6, set `KROMA_HOST`:

```bash
KROMA_HOST="::"
```

At home, KROMA treats a device as local when it is in the same IPv6 network as
the server, the same `/64`. If your home has several IPv6 networks, add their
ranges, such as `2001:db8:1::/56`, to **Allowed local networks** in
**Server** > **Network** > **Settings**.

## Turn on HTTPS on your home network

Browsers only allow passkeys, and some other security features, on an HTTPS
address or on `localhost`. To use them at an address such as
`http://192.168.1.50:4040`, KROMA can also serve HTTPS with a certificate it
makes itself.

1. Set `KROMA_HTTPS=1`. In Docker, also publish port `4443`:

   ```yaml
       ports:
         - "4040:4040"
         - "4443:4443"
       environment:
         KROMA_HTTPS: "1"
         KROMA_TLS_SANS: "192.168.1.50,nas.home"
   ```

2. List in `KROMA_TLS_SANS` every address you use to open KROMA. Outside
   Docker, KROMA finds the computer's own address and name by itself. Inside
   Docker it cannot, so list them.
3. Restart KROMA, then open `https://192.168.1.50:4443`.
4. The browser warns that the certificate is not trusted, because KROMA made
   it. To trust it on a device, download it from
   `http://192.168.1.50:4040/api/tls/cert.pem` and install it on that device.

HTTP on port `4040` keeps working. TV apps keep using it, because many TVs
cannot trust a certificate you made.

KROMA keeps the certificate in its data folder, under `tls`. After you change
`KROMA_TLS_SANS`, delete that folder and restart, so KROMA makes a new one.

To send every HTTP visitor to HTTPS, also set `KROMA_HTTPS_REDIRECT=1`. Leave it
off if you use a TV app.

## Serve the web app from another address

A browser only lets a page read KROMA's answers if the page comes from an
address KROMA trusts: KROMA itself, your home network, the address in
`KROMA_WEB_URL`, and the HTTPS address a trusted proxy serves KROMA at. The apps
for phones, TVs and computers are not affected.

If you host a KROMA web client yourself at another address, add it:

```bash
KROMA_ALLOWED_ORIGINS="https://kroma.example"
```

Every address in this list can act as a signed-in client of your server, so
list only addresses you control.
