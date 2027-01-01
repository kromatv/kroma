# Installer KROMA sur un téléphone ou une tablette

KROMA pour iPhone, iPad et Android est en version bêta. Sur iPhone et iPad,
vous l'installez avec TestFlight, l'app d'Apple qui sert à tester des apps. Sur
Android, vous l'installez depuis Google Play.

## iPhone et iPad

Il vous faut iOS ou iPadOS 16.4, ou une version plus récente.

1. Installez [TestFlight](https://apps.apple.com/app/testflight/id899247664)
   depuis l'App Store.
2. Ouvrez ce lien sur l'iPhone ou l'iPad :
   [testflight.apple.com/join/ZjgQdunW](https://testflight.apple.com/join/ZjgQdunW).
3. Touchez **Accepter**, puis **Installer**.

KROMA apparaît sur l'écran d'accueil. TestFlight vous prévient quand une
nouvelle version est prête. Une version bêta cesse de fonctionner 90 jours
après sa publication : gardez-la à jour.

La même bêta vous donne aussi KROMA sur votre Apple TV. Consultez
[Apple TV](apple-tv.md).

### Bêta ou canary

KROMA a deux liens TestFlight, et vous en choisissez un :

- **Bêta**, le lien ci-dessus. Une nouvelle version arrive au plus une fois
  par nuit, après une journée où l'app a changé.
- **Canary** :
  [testflight.apple.com/join/wxUevnw1](https://testflight.apple.com/join/wxUevnw1).
  Une nouvelle version arrive après chaque changement de l'app. Elle a été
  moins testée, et Apple vérifie chacune avant : elle peut arriver quelques
  heures après le changement.

Si vous rejoignez les deux, TestFlight vous propose la version la plus récente
des deux.

## Téléphone et tablette Android

Il vous faut Android 7 ou une version plus récente. Google Play installe KROMA,
puis ses mises à jour, sans que vous ayez rien à faire.

1. Ouvrez KROMA sur Google Play :
   [play.google.com/store/apps/details?id=tv.kroma.app](https://play.google.com/store/apps/details?id=tv.kroma.app).
2. Touchez **Installer**.

Si Google Play ne trouve pas KROMA, l'app n'y est pas encore publique. Devenez
d'abord testeur :

1. Rejoignez le groupe de testeurs avec votre compte Google :
   [groups.google.com/g/kroma-android-beta](https://groups.google.com/g/kroma-android-beta).
   Tant que vous n'en faites pas partie, la page indique que vous n'y avez pas
   accès.
2. Ouvrez la page du test et touchez **Devenir testeur** :
   [play.google.com/apps/testing/tv.kroma.app](https://play.google.com/apps/testing/tv.kroma.app).
   Elle peut mettre quelques heures à fonctionner après votre inscription au
   groupe.
3. Ouvrez de nouveau KROMA sur Google Play.

### Sans Google Play

Le fichier de chaque version, `KROMA-mobile-VERSION.apk`, est joint à sa
[page sur GitHub](https://github.com/kromatv/kroma/releases/latest).

1. Sur le téléphone, téléchargez le fichier, puis ouvrez-le.
2. Si Android le demande, autorisez votre navigateur à installer des
   applications, puis revenez en arrière et touchez **Installer**.

Vous installez vous-même chaque mise à jour, par-dessus la version que vous avez.

Pour passer du fichier à Google Play, désinstallez d'abord KROMA : l'un ne peut
pas remplacer l'autre. Les films téléchargés sur le téléphone sont alors
supprimés eux aussi.

## Se connecter à votre serveur

1. Ouvrez KROMA. Sur votre réseau domestique, il liste les serveurs qu'il
   trouve. Si le vôtre n'y est pas, sélectionnez **Ajouter un serveur** et
   saisissez son adresse, par exemple `http://192.168.1.50:4040`.
2. Connectez-vous avec votre compte.

Si le propriétaire vous a envoyé un lien d'invitation et que vous n'avez pas
encore de compte, créez-le dans l'application :

1. Ouvrez le lien sur votre téléphone. KROMA s'ouvre et affiche l'adresse du
   serveur. Si c'est votre navigateur qui s'ouvre, sélectionnez **Ouvrir dans
   l'app**.
2. Si vous connaissez ce serveur, sélectionnez **Continuer**.
3. Saisissez votre e-mail, un nom et un mot de passe, ou choisissez un
   fournisseur comme Google si le serveur en propose un.
4. Choisissez votre image, puis sélectionnez **Continuer**.

Vous pouvez aussi copier le lien, sélectionner **J'ai une invitation** dans la
liste des serveurs de l'application, et le coller à cet endroit.

Hors de chez vous, l'application n'atteint le serveur que si celui-ci est
accessible depuis Internet. Consultez
[HTTPS, reverse proxy et accès distant](network.md). Si KROMA fonctionne avec les
données mobiles mais pas sur un Wi-Fi, ce réseau
[bloque l'adresse](troubleshooting.md#kroma-fonctionne-avec-les-données-mobiles-mais-pas-sur-un-wi-fi).

## Envoyer un film ou une série à quelqu'un

1. Ouvrez le film ou la série, puis sélectionnez **Plus** > **Partager**.
2. Choisissez comment envoyer le lien, par exemple par message ou par e-mail.

Sur un téléphone qui a KROMA, le lien ouvre le titre dans l'application. La
première fois, KROMA affiche l'adresse du serveur et attend que vous
sélectionniez **Continuer**. Sur un ordinateur, le lien ouvre une page qui mène
au serveur. La personne doit avoir un compte sur votre serveur.

La page web du serveur propose le même **Partager** dans son menu. Sur un
ordinateur, il copie le lien.

Le lien fonctionne hors de chez vous seulement si le serveur est accessible
depuis Internet et connaît son adresse publique. Consultez
[HTTPS, reverse proxy et accès distant](network.md).

## Changer de langue

KROMA démarre dans la langue de votre téléphone. Pour en choisir une autre,
dans KROMA, ouvrez **Compte** > **Réglages** > **Langue de l'interface**. Vos
autres appareils suivent ce choix pour votre profil.

Vous pouvez aussi la choisir dans les réglages du téléphone :

- **iPhone et iPad :** ouvrez **Réglages** > **KROMA** > **Langue**. iOS
  relance KROMA dans cette langue. Une langue choisie dans KROMA ne modifie pas
  ce réglage : si les deux diffèrent, KROMA l'indique sous **Langue de
  l'interface**, avec **Ouvrir les réglages** pour la changer là aussi. Si
  **Langue** n'apparaît pas, ajoutez une deuxième langue dans **Réglages** >
  **Général** > **Langue et région** : iOS n'affiche ce réglage qu'aux personnes
  qui en utilisent plusieurs.
- **Android 13 ou version ultérieure :** ouvrez **Paramètres** >
  **Applications** > **KROMA** > **Langue**. Une langue choisie dans KROMA s'y
  affiche aussi.

## Supprimer votre compte

Vous pouvez supprimer vous-même votre compte, depuis l'application ou depuis la
page web de votre serveur. Votre profil, votre liste, votre historique et vos
appareils sont effacés de ce serveur, sans retour possible. Les films et les
séries restent.

1. Ouvrez **Compte**, puis touchez votre photo ou votre nom. Dans un navigateur,
   ouvrez les réglages de votre compte, onglet **Sécurité**.
2. En bas de la page, choisissez **Supprimer mon compte**.
3. Saisissez votre mot de passe, puis choisissez de nouveau **Supprimer mon
   compte**. L'application retire aussi du téléphone ce que votre compte y avait
   téléchargé, puis vous déconnecte.

Si vous vous connectez par un autre service, sans mot de passe, KROMA demande
seulement de confirmer.

Si vous êtes la seule personne à pouvoir gérer le serveur, KROMA vous demande de
donner d'abord à quelqu'un d'autre le droit de gérer les comptes et les réglages,
dans **Serveur** > **Utilisateurs**. Pour supprimer un serveur que vous êtes seul
à utiliser, désinstallez-le et effacez son dossier de données.

Si vous ne pouvez plus vous connecter, adressez-vous à la personne qui gère votre
serveur : elle peut supprimer votre compte dans **Serveur** > **Utilisateurs**.
KROMA n'en a aucune copie, car votre compte n'existe que sur ce serveur.

## Étapes suivantes

- Connectez un téléviseur depuis votre téléphone :
  [Téléviseurs](tv.md#se-connecter-sur-le-téléviseur).
- [Dépannage](troubleshooting.md#un-téléviseur-ou-une-application-ne-trouve-pas-le-serveur).
