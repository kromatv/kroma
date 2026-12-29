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
| [Un port sur votre routeur](#par-un-port-sur-votre-routeur) | un routeur qui autorise l'UPnP, une adresse IPv4 publique | la solution la plus rapide : rien entre votre appareil et le serveur |
| [KROMA+](#avec-kroma) | une licence KROMA+, payée à l'année ou au mois | ne rien configurer : KROMA ouvre un port si votre routeur le permet, et le relais fait le reste |
| [Votre propre reverse proxy](#derrière-votre-propre-reverse-proxy) | un nom de domaine, un reverse proxy comme Caddy ou nginx, le port 443 ouvert sur votre routeur | ceux qui en utilisent déjà un |
| Un VPN vers votre domicile, comme WireGuard ou Tailscale | l'app VPN sur chaque appareil | ceux qui ne veulent pas du tout de KROMA sur Internet |

> [!WARNING]
> Ne redirigez pas le port `4040` de votre routeur vers KROMA. En HTTP non
> chiffré, votre mot de passe et votre session traversent Internet en clair.
> Utilisez l'une des solutions ci-dessus : toutes chiffrent la connexion.

### Par un port sur votre routeur

Le module **Accès distant** peut demander à votre routeur, en UPnP, de
rediriger un port HTTPS vers le serveur. Vos appareils joignent alors
le serveur sans intermédiaire : c'est la solution la plus rapide pour regarder
hors de chez vous.

1. Ouvrez **Serveur** > **Modules** et installez **Accès distant**.
2. Autorisez l'UPnP dans les réglages de votre routeur. Beaucoup de routeurs
   l'autorisent déjà.
3. Ouvrez **Serveur** > **Accès distant** et, sous **Connexion directe (UPnP)**,
   activez **Ouvrir un port sur mon routeur**.

Jusqu'à la version 0.1.40, il faut aussi activer **HTTPS (auto-signé)** dans
**Serveur** > **Réseau** > **Réglages**, puis redémarrer KROMA.

KROMA affiche d'abord **Recherche de votre routeur…**. Certains routeurs ne se
signalent que toutes les quelques minutes : comptez jusqu'à dix minutes. KROMA
obtient ensuite un certificat pour votre adresse publique, puis affiche **Les
apps se connectent en direct** avec cette adresse, par exemple
`https://203.0.113.7`. Il renouvelle la redirection et le certificat tant qu'il
tourne, et referme le port quand vous désactivez l'option.

Une app qui joint déjà votre serveur à une autre adresse publique, une adresse
KROMA+ ou votre propre domaine, passe d'elle-même à celle-ci, vidéos comprises.
Elle revient à la première quand celle-ci ne répond plus. Très loin de chez vous,
une app garde la première adresse si le chemin est meilleur. Dans une app sans
adresse publique, saisissez celle-ci. Votre fournisseur d'accès peut la changer de
temps en temps : une app qui connaît aussi l'autre adresse y trouve la nouvelle.

| KROMA affiche | Que faire |
| --- | --- |
| **HTTPS est désactivé** | Jusqu'à la version 0.1.40, activez HTTPS comme indiqué ci-dessus. Avec une version plus récente, un autre programme utilise le port HTTPS : choisissez un autre **Port HTTPS** dans **Serveur** > **Réseau** > **Réglages**. KROMA n'ouvre jamais son port HTTP non chiffré. |
| **Aucun routeur trouvé** | Activez l'UPnP dans les réglages de votre routeur. |
| **Port ouvert** | Votre routeur n'a pas donné à KROMA le port `443`, le seul sur lequel un certificat peut être vérifié, souvent parce qu'un autre appareil l'occupe. Les apps ne peuvent pas utiliser cette adresse. Supprimez cette règle sur le routeur, et KROMA prendra le port dans les 15 minutes. |
| **Pas de certificat** | La raison s'affiche sous l'état, et KROMA réessaie tout seul. Vérifiez que votre fournisseur d'accès ne bloque pas le port `443`. |
| **Port déjà utilisé** | Votre routeur redirige ce port vers un autre appareil. Changez **Port HTTPS** dans **Serveur** > **Réseau** > **Réglages**, ou supprimez cette règle sur le routeur. |
| **Refusé par votre routeur** | La raison donnée par le routeur s'affiche sous l'état. Cherchez une option UPnP ou de redirection de ports dans ses réglages. |
| **Routeur injoignable** | KROMA réessaie tout seul. Vérifiez que le routeur est allumé. |

Si KROMA signale aussi que l'adresse de votre routeur n'est pas publique, un
autre routeur ou votre fournisseur d'accès se trouve devant le vôtre. Le port
est ouvert sur votre routeur, mais rien ne l'atteint depuis Internet. Utilisez
plutôt [KROMA+](#avec-kroma) ou un VPN.

> [!NOTE]
> Le certificat est gratuit et vient de [Let's Encrypt](https://letsencrypt.org).
> En activant l'option, vous acceptez ses
> [conditions d'utilisation](https://letsencrypt.org/repository/). Votre adresse
> publique figure alors dans les registres publics de certificats, et toute
> personne ayant un compte sur votre serveur peut la voir. Si vous avez activé
> HTTPS sur votre réseau local, `https://192.168.1.50:4443` garde le certificat
> créé par KROMA.

### Avec KROMA+

KROMA+ est une licence qui donne accès au relais de KROMA, payée à l'année ou au
mois. Votre serveur se connecte au relais, et vos apps le joignent par là : aucun
port à ouvrir et aucun domaine à acheter. La connexion est chiffrée de l'app
jusqu'à votre serveur : le relais la transporte sans pouvoir la lire. Tout le
reste de KROMA est gratuit, y compris la connexion directe ci-dessus.

Le relais est la solution de secours. Quand vous achetez une offre ou saisissez une
licence, KROMA active aussi la [connexion directe](#par-un-port-sur-votre-routeur) :
il demande à votre routeur d'ouvrir un port et, si cela fonctionne, vos apps joignent
le serveur sans intermédiaire. Si votre routeur refuse, tout passe par le relais, et
vous n'avez rien à faire.

Avec une connexion directe, l'adresse publique de votre domicile figure dans les
registres publics de certificats, et toute personne ayant un compte sur votre serveur
peut la voir. Pour n'utiliser que le relais, désactivez **Se connecter directement
quand c'est possible** avant de payer ou de saisir la licence, ou **Ouvrir un port sur
mon routeur** à tout moment.

KROMA+ demande KROMA 0.1.40 ou une version plus récente sur le serveur.

1. Ouvrez **Serveur** > **Modules** et installez **Accès distant**.
2. Ouvrez **Serveur** > **Accès distant**. Sous **KROMA+**, sélectionnez **Voir
   les offres**, choisissez **À l'année** ou **Au mois**, puis sélectionnez le prix
   d'une offre. La page de paiement s'ouvre dans votre navigateur.
3. Payez, puis revenez dans KROMA. La licence s'affiche toute seule.
4. Sous **Adresse de ce serveur**, attendez l'état **Joignable**, en général moins
   d'une minute. Copiez l'adresse, ouvrez-la dans un navigateur ou saisissez-la dans
   les apps, et donnez-la aux personnes avec qui vous partagez votre serveur.
5. L'adresse commence par une suite de lettres impossible à retenir. Pour la
   remplacer, sélectionnez **Choisir un nom**, saisissez-en un, par exemple `max`,
   puis sélectionnez **Enregistrer**.

Choisissez le nom avant de donner l'adresse. L'ancienne cesse de fonctionner, et
tout le monde doit se reconnecter à la nouvelle. Le nom est visible de tous, car les
certificats figurent dans des registres publics. Vous pouvez le changer 3 fois en
30 jours. Il suit la licence quand vous la passez sur un autre serveur, et un nom
que vous abandonnez reste fermé aux autres pendant un an.

Si vous avez un domaine, le serveur peut aussi répondre à l'une de ses adresses, par
exemple `films.example.com`. Si vous voulez un nom pour le serveur, choisissez-le
d'abord : quand il change, il faut faire pointer le domaine vers la nouvelle adresse
et l'associer de nouveau.

1. Sélectionnez **Associer un domaine** et saisissez le sous-domaine.
2. Là où vous gérez votre domaine, créez un enregistrement CNAME avec le nom et la
   cible affichés dans la fenêtre. Chez Cloudflare, désactivez le proxy pour cet
   enregistrement, sinon KROMA ne voit pas où il mène.
3. Revenez dans KROMA et sélectionnez **Enregistrer**. Un nouvel enregistrement peut
   mettre jusqu'à une heure à être visible. Si KROMA indique que le domaine ne mène
   pas encore à votre serveur, enregistrez de nouveau plus tard.
4. Sous **Votre domaine**, attendez l'état **Joignable**.

La première adresse continue de fonctionner : personne n'a besoin de se reconnecter.

Dès que KROMA+ a des relais dans plusieurs pays, **Emplacement du relais** s'affiche
sous l'adresse. En **Automatique**, votre serveur passe par le relais qu'il joint le
plus vite. Choisissez-en un autre s'il convient mieux aux personnes avec qui vous
partagez. L'adresse reste la même, et les lectures en cours ne sont pas
interrompues.

Les offres indiquent les pays où KROMA+ est en vente. Une commande dont l'adresse de
facturation se trouve ailleurs est remboursée en totalité, et aucune licence
n'apparaît.

Si vous avez déjà une licence, saisissez plutôt sa clé dans **Clé de licence** et
sélectionnez **Utiliser cette licence**.

Pour changer d'offre, passer de l'année au mois ou l'inverse, ou résilier,
sélectionnez **Gérer l'abonnement**. Un changement prend effet tout de suite, et ce
qui reste de votre dernier paiement est déduit du nouveau prix. Si vous résiliez, la
licence reste valable jusqu'au dernier jour payé.

Une offre comprend un volume de trafic par mois et une vitesse maximale, partagés
entre tous ceux qui regardent par le relais. Le nombre de comptes de votre serveur
n'a pas d'importance. La page affiche le trafic déjà utilisé, et si les apps peuvent
se connecter directement. Ce que vous regardez à la maison, ou par une connexion
directe, ne compte pas.

| KROMA affiche | Ce que cela signifie |
| --- | --- |
| **Active** | La licence est payée. |
| **Ralentie** | Le trafic du mois est épuisé. Le relais fonctionne toujours, à 4 Mbit/s, jusqu'au premier du mois suivant. |
| **Bloquée** | KROMA a coupé le relais pour ce serveur. La raison s'affiche sous l'état. |
| **Expirée** | La licence a été résiliée, remboursée ou n'a pas été renouvelée. Si le paiement d'un renouvellement échoue, le relais continue d'abord pendant 14 jours. |

L'adresse a son propre état :

| KROMA affiche | Ce que cela signifie |
| --- | --- |
| **Joignable** | L'adresse fonctionne partout. |
| **Obtention du certificat en cours…** | Let's Encrypt vérifie l'adresse, la première fois et après un changement de nom. |
| **Pas de certificat** | Let's Encrypt n'en a pas délivré, et la raison s'affiche dessous. KROMA réessaie tout seul. |
| **Relais injoignable** | Votre serveur ne peut pas se connecter au relais. Vérifiez sa connexion à Internet, et que son pare-feu laisse sortir les connexions. |
| **Refusé par le relais** | Le relais n'accepte pas la licence pour le moment, ou n'a plus de place. KROMA réessaie tout seul. |

Si KROMA affiche **Joignable** et qu'une personne n'arrive pas à ouvrir l'adresse,
son Wi-Fi la
[bloque peut-être](troubleshooting.md#kroma-fonctionne-avec-les-données-mobiles-mais-pas-sur-un-wi-fi).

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
> Le service des licences reçoit le volume passé chaque jour par le relais et le
> temps que met votre serveur à joindre chaque relais, jamais qui regarde ni quoi. La
> page [Confidentialité](https://kroma.tv/fr/privacy) indique ce qu'il conserve et
> pendant combien de temps.

### Remplacer le Cloudflare Tunnel

Le module **Accès distant** pouvait faire tourner un Cloudflare Tunnel. KROMA ne
le propose plus aux serveurs qui n'en ont pas, car les offres Free, Pro et
Business de Cloudflare
[n'autorisent pas la vidéo](https://developers.cloudflare.com/fundamentals/reference/policies-compliances/delivering-videos-with-cloudflare/)
par ce moyen. Si votre serveur en a déjà un, il continue de fonctionner jusqu'à ce
qu'une prochaine version de KROMA le supprime. Ses réglages se trouvent en bas de
**Serveur** > **Accès distant**.

1. Mettez en place [un port sur votre routeur](#par-un-port-sur-votre-routeur) ou
   [KROMA+](#avec-kroma).
2. Saisissez la nouvelle adresse dans les apps que vous utilisez hors de chez
   vous, et vérifiez qu'une vidéo se lit.
3. Si **URL personnalisée** contient l'adresse du tunnel, remplacez-la par la
   nouvelle et sélectionnez **Enregistrer**.
4. Sous **Connecteur géré (Cloudflare Tunnel)**, désactivez **Activer l'accès
   distant**.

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
local, l'adresse de `KROMA_WEB_URL`, et l'adresse HTTPS à laquelle un proxy de
confiance sert KROMA. Les apps pour téléphones, téléviseurs et ordinateurs ne
sont pas concernées.

Si vous hébergez vous-même un client web KROMA à une autre adresse, ajoutez-la :

```bash
KROMA_ALLOWED_ORIGINS="https://kroma.example"
```

Chaque adresse de cette liste peut agir comme un client connecté à votre
serveur : n'indiquez que des adresses que vous contrôlez.
