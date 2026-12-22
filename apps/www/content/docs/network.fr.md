# HTTPS, reverse proxy et accès distant

Sur votre réseau local, KROMA répond en HTTP non chiffré, sur le port `4040`, et
ne demande aucune configuration. Cette page couvre le reste : regarder hors de
chez vous, placer KROMA derrière votre propre nom de domaine et activer HTTPS.

## Regarder hors de chez vous

Votre téléphone en données mobiles, ou un téléviseur chez un ami, ne peut pas
joindre une adresse comme `192.168.1.50`. Pour joindre KROMA depuis Internet,
choisissez l'une de ces solutions :

| Solution | Prérequis | Idéale pour |
| --- | --- | --- |
| [Module Accès distant](#avec-le-module-accès-distant) | un compte Cloudflare gratuit et un domaine sur Cloudflare | la plupart des gens : aucun port à ouvrir sur votre routeur |
| [Un port sur votre routeur](#par-un-port-sur-votre-routeur) | un routeur qui autorise l'UPnP, une adresse IPv4 publique, HTTPS activé dans KROMA | la solution la plus rapide : rien entre votre appareil et le serveur |
| [KROMA+](#avec-kroma) | une licence KROMA+, payée chaque année | les routeurs qui ne peuvent pas ouvrir de port, sans rien à configurer |
| [Votre propre reverse proxy](#derrière-votre-propre-reverse-proxy) | un nom de domaine, un reverse proxy comme Caddy ou nginx, le port 443 ouvert sur votre routeur | ceux qui en utilisent déjà un |
| Un VPN vers votre domicile, comme WireGuard ou Tailscale | l'app VPN sur chaque appareil | ceux qui ne veulent pas du tout de KROMA sur Internet |

> [!WARNING]
> Ne redirigez pas le port `4040` de votre routeur vers KROMA. En HTTP non
> chiffré, votre mot de passe et votre session traversent Internet en clair.
> Utilisez l'une des solutions ci-dessus : toutes chiffrent la connexion.

### Avec le module Accès distant

Le module **Accès distant** publie KROMA à l'adresse HTTPS de votre choix grâce
à un Cloudflare Tunnel, sans aucun port à ouvrir sur votre routeur.

1. Créez un tunnel dans le tableau de bord Cloudflare et copiez son jeton de
   connecteur. Le
   [guide des tunnels](https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/get-started/create-remote-tunnel/)
   de Cloudflare explique comment faire. Faites pointer son nom d'hôte public,
   par exemple `kroma.example.com`, vers `http://localhost:4040`.
2. Dans KROMA, ouvrez **Serveur** > **Modules** et installez **Accès distant**.
3. Ouvrez **Serveur** > **Accès distant**.
4. Dans **URL personnalisée**, saisissez `https://kroma.example.com`.
5. Sous **Connecteur géré (Cloudflare Tunnel)**, activez
   **Activer l'accès distant**, collez le jeton dans **Jeton du tunnel**, puis
   sélectionnez **Enregistrer**.

KROMA démarre le connecteur et affiche **Connecté** dès que Cloudflare l'a
accepté. S'il affiche **Refusé par Cloudflare**, le jeton ne correspond plus à
un tunnel de votre compte, par exemple parce que le tunnel a été supprimé ou son
jeton renouvelé : copiez à nouveau le jeton depuis la page du tunnel et
collez-le. Si vous gérez déjà un tunnel vous-même, laissez **Activer l'accès
distant** désactivé et renseignez seulement **URL personnalisée**.

### Par un port sur votre routeur

Le module **Accès distant** peut aussi demander à votre routeur, en UPnP, de
rediriger le port HTTPS de KROMA vers le serveur. Vos appareils joignent alors
le serveur sans intermédiaire : c'est la solution la plus rapide pour regarder
hors de chez vous.

1. Ouvrez **Serveur** > **Réseau** > **Réglages**, activez
   **HTTPS (auto-signé)** et redémarrez KROMA.
2. Autorisez l'UPnP dans les réglages de votre routeur. Beaucoup de routeurs
   l'autorisent déjà.
3. Ouvrez **Serveur** > **Accès distant** et, sous **Connexion directe (UPnP)**,
   activez **Ouvrir un port sur mon routeur**.

KROMA affiche d'abord **Recherche de votre routeur…**. Certains routeurs ne se
signalent que toutes les quelques minutes : comptez jusqu'à dix minutes. KROMA
obtient ensuite un certificat pour votre adresse publique, puis affiche **Les
apps se connectent en direct** avec cette adresse, par exemple
`https://203.0.113.7`. Il renouvelle la redirection et le certificat tant qu'il
tourne, et referme le port quand vous désactivez l'option.

Une app qui joint déjà votre serveur à une autre adresse publique, un tunnel ou
votre propre domaine, passe d'elle-même à celle-ci, vidéos comprises. Elle
revient à la première quand celle-ci ne répond plus. Dans une app sans adresse
publique, saisissez celle-ci. Votre fournisseur d'accès peut la changer de temps
en temps : gardez le tunnel si vous le pouvez, les apps y trouvent la nouvelle
adresse.

| KROMA affiche | Que faire |
| --- | --- |
| **HTTPS est désactivé** | Suivez l'étape 1. KROMA n'ouvre jamais son port HTTP non chiffré. |
| **Aucun routeur trouvé** | Activez l'UPnP dans les réglages de votre routeur. |
| **Port ouvert** | Votre routeur n'a pas donné à KROMA le port `443`, le seul sur lequel un certificat peut être vérifié, souvent parce qu'un autre appareil l'occupe. Les apps ne peuvent pas utiliser cette adresse. Supprimez cette règle sur le routeur, et KROMA prendra le port dans les 15 minutes. |
| **Pas de certificat** | La raison s'affiche sous l'état, et KROMA réessaie tout seul. Vérifiez que votre fournisseur d'accès ne bloque pas le port `443`. |
| **Port déjà utilisé** | Votre routeur redirige ce port vers un autre appareil. Changez **Port HTTPS** dans **Serveur** > **Réseau** > **Réglages**, ou supprimez cette règle sur le routeur. |
| **Refusé par votre routeur** | La raison donnée par le routeur s'affiche sous l'état. Cherchez une option UPnP ou de redirection de ports dans ses réglages. |
| **Routeur injoignable** | KROMA réessaie tout seul. Vérifiez que le routeur est allumé. |

Si KROMA signale aussi que l'adresse de votre routeur n'est pas publique, un
autre routeur ou votre fournisseur d'accès se trouve devant le vôtre. Le port
est ouvert sur votre routeur, mais rien ne l'atteint depuis Internet. Utilisez
plutôt le tunnel.

> [!NOTE]
> Le certificat est gratuit et vient de [Let's Encrypt](https://letsencrypt.org).
> En activant l'option, vous acceptez ses
> [conditions d'utilisation](https://letsencrypt.org/repository/). Votre adresse
> publique figure alors dans les registres publics de certificats, et toute
> personne ayant un compte sur votre serveur peut la voir. Chez vous,
> `https://192.168.1.50:4443` garde le certificat créé par KROMA.

### Avec KROMA+

KROMA+ est une licence annuelle qui donne accès au relais de KROMA. Votre serveur
se connecte au relais, et vos apps le joignent par là : aucun port à ouvrir et
aucun domaine à acheter. La connexion est chiffrée de l'app jusqu'à votre
serveur : le relais la transporte sans pouvoir la lire. Tout le reste de KROMA
est gratuit, y compris la connexion directe ci-dessus.

1. Ouvrez **Serveur** > **Modules** et installez **Accès distant**.
2. Ouvrez **Serveur** > **Accès distant**. Sous **KROMA+**, sélectionnez **Voir
   les offres**, puis choisissez-en une. La page de paiement s'ouvre dans votre
   navigateur.
3. Payez, puis revenez dans KROMA. La licence s'affiche toute seule.

Les offres indiquent les pays où KROMA+ est en vente. Une commande dont l'adresse de
facturation se trouve ailleurs est remboursée en totalité, et aucune licence
n'apparaît.

Si vous avez déjà une licence, saisissez plutôt sa clé dans **Clé de licence** et
sélectionnez **Utiliser cette licence**.

Une offre comprend un volume de trafic par mois et une vitesse maximale, partagés
entre tous ceux qui regardent par le relais. Le nombre de comptes de votre serveur
n'a pas d'importance. La page affiche le trafic déjà utilisé. Ce que vous regardez à
la maison, ou par une connexion directe, ne compte pas.

| KROMA affiche | Ce que cela signifie |
| --- | --- |
| **Active** | La licence est payée. |
| **Ralentie** | Le trafic du mois est épuisé. Le relais fonctionne toujours, à 4 Mbit/s, jusqu'au premier du mois suivant. |
| **Bloquée** | KROMA a coupé le relais pour ce serveur. La raison s'affiche sous l'état. |
| **Expirée** | La licence a été résiliée, remboursée ou n'a pas été renouvelée. Si le paiement d'un renouvellement échoue, le relais continue d'abord pendant 14 jours. |

Une licence ne sert qu'à un serveur à la fois. Pour la déplacer, sélectionnez
**Ne plus l'utiliser ici**, gardez la clé que KROMA affiche et saisissez-la sur
l'autre serveur. Pour pouvoir la déplacer même si ce serveur tombe en panne,
sélectionnez dès maintenant **Obtenir une clé de licence** et gardez cette clé en
lieu sûr.

Si vous avez perdu la clé d'une licence achetée, ouvrez
[kroma.tv/fr/plus/recover](https://kroma.tv/fr/plus/recover) et saisissez
l'adresse e-mail utilisée pour le paiement. KROMA vous envoie un lien, valable une
heure et une seule fois, qui crée une nouvelle clé. L'ancienne ne fonctionne plus.

> [!NOTE]
> Le service des licences reçoit le volume passé chaque jour par le relais, jamais
> qui regarde ni quoi. La page
> [Confidentialité](https://kroma.tv/fr/privacy) indique ce qu'il conserve et
> pendant combien de temps.

### Derrière votre propre reverse proxy

Faites pointer le proxy vers `http://SERVER_IP:4040`. Indiquez ensuite à KROMA
son adresse publique, pour que les liens qu'il envoie, comme la réinitialisation
du mot de passe et la connexion d'un téléviseur, l'utilisent : renseignez
**URL personnalisée** dans **Serveur** > **Accès distant**, ou définissez
`KROMA_WEB_URL`, que les liens d'invitation utilisent aussi.

KROMA ne lit l'adresse réelle du visiteur dans `X-Forwarded-For` que si la
requête vient d'un proxy de confiance. Un proxy sur le même ordinateur est
toujours de confiance, sauf si KROMA tourne dans Docker : un proxy sur l'hôte
atteint alors le conteneur par le réseau de Docker, comme un proxy situé
ailleurs. Un tel proxy, dans un autre conteneur ou sur une autre machine, doit
être déclaré :

```bash
KROMA_TRUSTED_PROXIES="172.18.0.0/16"
```

Indiquez l'adresse du proxy lui-même, ou la plage de son réseau Docker.
Séparez-en plusieurs par des virgules.

> [!IMPORTANT]
> Sans ce réglage, KROMA prend chaque visiteur pour le proxy. Deux choses ne
> fonctionnent alors plus : la connexion d'un téléviseur depuis un téléphone
> considère tout le monde comme un seul réseau, et la protection contre les
> tentatives de mot de passe compte tout le monde comme un seul visiteur. Ne
> déclarez que le proxy : toute adresse de la liste peut se faire passer pour
> n'importe qui. Déclaré ou non, créez le compte propriétaire à l'adresse du
> serveur lui-même, pas à travers le proxy.

Le proxy doit ajouter l'adresse du visiteur à la fin de `X-Forwarded-For`, sans
remplacer l'en-tête. Caddy et Traefik le font par défaut. Dans nginx :

```nginx
proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
```

KROMA lit aussi `CF-Connecting-IP`, envoyé par Cloudflare, quand la requête
n'a pas d'en-tête `X-Forwarded-For`.

### En IPv6

Avec IPv6, l'ordinateur qui fait tourner KROMA a sa propre adresse publique :
votre routeur n'a aucun port à rediriger. La plupart des routeurs bloquent
quand même les connexions qui viennent d'Internet. Autorisez-les dans le
pare-feu IPv6 du routeur, uniquement vers l'adresse de cet ordinateur.

IPv6 ne remplace pas HTTPS. Gardez un reverse proxy devant KROMA et autorisez
le port `443` vers lui, jamais le port `4040`. Dans le DNS de votre nom de
domaine, ajoutez un enregistrement `AAAA` avec l'adresse IPv6 du proxy.

Un appareil ne joint cette adresse que depuis un réseau qui a lui aussi IPv6.
C'est le cas de la plupart des réseaux mobiles. Beaucoup de réseaux
d'entreprise et d'hôtel ne l'ont pas.

KROMA lui-même écoute en IPv4. Un reverse proxy sur le même ordinateur n'a
besoin de rien d'autre, car il joint KROMA à `http://127.0.0.1:4040`. Pour que
KROMA réponde aussi en IPv6, définissez `KROMA_HOST` :

```bash
KROMA_HOST="::"
```

Chez vous, KROMA considère un appareil comme local quand il est dans le même
réseau IPv6 que le serveur, le même `/64`. Si votre domicile compte plusieurs
réseaux IPv6, ajoutez leurs plages, par exemple `2001:db8:1::/56`, à
**Réseaux locaux autorisés** dans **Serveur** > **Réseau** > **Réglages**.

## Activer HTTPS sur votre réseau local

Les navigateurs n'autorisent les clés d'accès, et quelques autres fonctions de
sécurité, que sur une adresse HTTPS ou sur `localhost`. Pour les utiliser à une
adresse comme `http://192.168.1.50:4040`, KROMA peut aussi servir HTTPS avec un
certificat qu'il crée lui-même.

1. Définissez `KROMA_HTTPS=1`. Dans Docker, publiez aussi le port `4443` :

   ```yaml
       ports:
         - "4040:4040"
         - "4443:4443"
       environment:
         KROMA_HTTPS: "1"
         KROMA_TLS_SANS: "192.168.1.50,nas.home"
   ```

2. Indiquez dans `KROMA_TLS_SANS` chaque adresse que vous utilisez pour ouvrir
   KROMA. Hors de Docker, KROMA trouve seul l'adresse et le nom de
   l'ordinateur. Dans Docker, il ne le peut pas : indiquez-les.
3. Redémarrez KROMA, puis ouvrez `https://192.168.1.50:4443`.
4. Le navigateur avertit que le certificat n'est pas fiable, parce que KROMA
   l'a créé. Pour lui faire confiance sur un appareil, téléchargez-le depuis
   `http://192.168.1.50:4040/api/tls/cert.pem` et installez-le sur cet
   appareil.

Le HTTP sur le port `4040` continue de fonctionner. Les apps TV continuent de
l'utiliser, car beaucoup de téléviseurs ne peuvent pas faire confiance à un
certificat que vous avez créé.

KROMA conserve le certificat dans son dossier de données, sous `tls`. Après
avoir modifié `KROMA_TLS_SANS`, supprimez ce dossier et redémarrez : KROMA en
crée un nouveau.

Pour rediriger chaque visiteur HTTP vers HTTPS, définissez aussi
`KROMA_HTTPS_REDIRECT=1`. Laissez ce réglage désactivé si vous utilisez une app
TV.

## Servir l'application web depuis une autre adresse

Un navigateur ne laisse une page lire les réponses de KROMA que si la page vient
d'une adresse à laquelle KROMA fait confiance : KROMA lui-même, votre réseau
local, `tv.kroma.tv`, l'adresse de `KROMA_WEB_URL`, et l'adresse HTTPS à
laquelle un proxy de confiance sert KROMA. Les apps pour téléphones,
téléviseurs et ordinateurs ne sont pas concernées.

Si vous hébergez vous-même un client web KROMA à une autre adresse, ajoutez-la :

```bash
KROMA_ALLOWED_ORIGINS="https://kroma.example"
```

Chaque adresse de cette liste peut agir comme un client connecté à votre
serveur : n'indiquez que des adresses que vous contrôlez.
