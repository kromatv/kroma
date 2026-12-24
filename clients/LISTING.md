# Store listing copy: LG Content Store and Samsung Apps TV

Ready-to-paste text for both TV submissions. Shared, because the two listings
should say the same thing: divergent descriptions of the same app are a content-
test question nobody wants to answer twice.

**The one rule this copy follows:** it describes the *client*, and only the
client. KROMA the product also indexes, downloads and manages media, but none of
that is in this app, or in the server as it ships (see the LG
[STORE.md §10](../clients/webos/STORE.md) / Samsung
[STORE.md §10](../clients/tizen/STORE.md)). The app is a player for a server the
viewer runs. Every sentence here is true of the thing being submitted, which is
what makes it defensible when a reviewer reads it next to the binary.

So: no "torrent", no "indexer", no "download", no "VPN", and no naming of any
title, studio or service anywhere in the listing. A screenshot shows only
Blender's open films.

---

## App title

```
KROMA
```

## Short description / summary

*(Samsung: summary, 200 char max. LG: shown under the title.)*

```
The living-room client for your own KROMA media server. Direct-play HEVC, built for the remote.
```

French:

```
Le client salon de votre propre serveur multimédia KROMA. Lecture directe HEVC, pensée pour la télécommande.
```

## Long description (English, mandatory default language)

```
KROMA turns your television into the front end for a media server you run yourself.

Point it at your KROMA server (on your home network, or anywhere you can reach it) and your own library is on the big screen: films, series, where you left off, and per-profile suggestions, in a calm amber-on-charcoal interface designed for a remote control rather than a mouse.

DIRECT PLAY, NOT TRANSCODING
KROMA hands your files to the television untouched and lets the panel's own decoder do the work. HEVC/H.265, 10-bit and HDR included, plays at full quality: no server sweating over a re-encode, no quality lost on the way to the screen.

BUILT FOR THE REMOTE
Every screen is driven by the D-pad. Arrows move, OK opens, Back returns; the media keys drive the player. Focus is always visible and always somewhere, so the remote never stops working.

PROFILES THAT STAY SEPARATE
Each profile keeps its own progress, its own list and its own language and subtitle preferences. A profile can be PIN-locked. Pair one on this television in seconds with Quick Connect, from a device already signed in.

MORE THAN ONE SERVER
Add as many servers as you like and switch between them; the app shows which are reachable before you pick one.

CAST FROM YOUR PHONE
Send a title from the KROMA mobile app to this television and drive playback from your hand.

WHAT KROMA IS NOT
It is not a streaming service. There is no catalogue to subscribe to, nothing to buy, and no account to create with us. The app shows only what your own server serves. It collects nothing about you: no analytics, no tracking, no advertising.

Requires a KROMA server, which is free and open source. See kroma.tv.
```

## Long description (French, second service language)

```
KROMA fait de votre téléviseur la façade d'un serveur multimédia que vous hébergez vous-même.

Indiquez l'adresse de votre serveur KROMA (sur votre réseau, ou partout où vous pouvez l'atteindre) et votre bibliothèque s'affiche sur grand écran : films, séries, reprise de lecture et suggestions par profil, dans une interface ambre sur charbon pensée pour une télécommande plutôt que pour une souris.

LECTURE DIRECTE, SANS TRANSCODAGE
KROMA transmet vos fichiers tels quels au téléviseur et laisse son décodeur faire le travail. Le HEVC/H.265, 10 bits et HDR compris, est lu en pleine qualité, sans serveur qui s'épuise à réencoder.

PENSÉE POUR LA TÉLÉCOMMANDE
Chaque écran se pilote à la croix directionnelle. Les flèches déplacent, OK ouvre, Retour revient ; les touches multimédia pilotent le lecteur.

DES PROFILS QUI RESTENT SÉPARÉS
Chaque profil conserve sa progression, sa liste et ses préférences de langue et de sous-titres, et peut être protégé par un code. Associez-en un sur ce téléviseur en quelques secondes avec la connexion rapide.

PLUSIEURS SERVEURS
Ajoutez autant de serveurs que vous voulez et passez de l'un à l'autre ; l'application indique lesquels répondent avant que vous choisissiez.

DEPUIS VOTRE TÉLÉPHONE
Envoyez un titre depuis l'application mobile KROMA vers ce téléviseur et pilotez la lecture depuis votre main.

CE QUE KROMA N'EST PAS
Ce n'est pas un service de streaming. Aucun catalogue auquel s'abonner, rien à acheter, aucun compte à créer chez nous : l'application n'affiche que ce que votre propre serveur lui sert. Elle ne collecte rien : aucune analyse d'usage, aucun traçage, aucune publicité.

Nécessite un serveur KROMA, libre et open source. Voir kroma.tv.
```

## Keywords

Neither store wants a title or a studio name here: those are the words that
attract a content-test question, and they describe someone else's product anyway.

Samsung takes at least 3 tags per language, and its form accepts **letters,
digits and commas only**: no spaces, no hyphens, and 50 bytes for the whole
field. Accented letters pass. So each tag is one word:

```
media,server,player,video,library,HEVC,HDR
```

French:

```
multimédia,serveur,lecteur,vidéo,HEVC,HDR
```

LG separates keywords with **spaces** and takes the longer list:

```
media server self-hosted home media personal library video player direct play HEVC HDR subtitles home network
```

## Category

| Store | Value |
| --- | --- |
| LG Content Store | Entertainment |
| Samsung Apps TV | Videos (the dropdown's exact wording, not "Video") |

## What's new (first release)

```
First release.
```

## Support and legal

| Field | Value |
| --- | --- |
| Website | https://kroma.tv |
| Support / contact | support@kroma.tv |
| Privacy policy | Samsung takes the URL `https://kroma.tv/privacy`, so it must be PUBLISHED there before that submission. **LG takes the TEXT, not a link** ("The privacy policy will be provided as text only, not as a link"), so paste [PRIVACY.md](../PRIVACY.md)'s body into Service Country Info. instead |
| Licence | AGPL-3.0-or-later (client and server are open source) |

> **Two mailboxes have to exist before submitting**: the support address and
> `privacy@kroma.tv` named in the policy. A reviewer bouncing an e-mail is a
> failed listing, and both stores check the contact.
