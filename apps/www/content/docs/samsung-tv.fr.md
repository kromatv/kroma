# Installer KROMA sur un téléviseur Samsung

Un téléviseur Samsung n'installe une application hors de sa boutique qu'en mode
développeur, quand elle est envoyée depuis un ordinateur du même réseau et
signée avec un certificat que Samsung délivre pour ce seul téléviseur. Ce guide
active le mode développeur, puis installe KROMA avec son propre installeur, qui
obtient aussi le certificat. Le premier téléviseur prend environ 10 minutes. Le
suivant, deux.

KROMA pour Samsung existe en deux fichiers. L'installeur choisit celui que
votre téléviseur peut faire fonctionner :

| Téléviseur | Fichier KROMA | Ce que c'est |
| --- | --- | --- |
| 2021 ou plus récent (Tizen 6.0 ou plus récent) | `KROMA-tizen-VERSION.tpk` | l'app native : elle tourne directement sur le téléviseur, sans navigateur |
| 2017 à 2020 | `KROMA-tizen-VERSION.wgt` | l'app web : Samsung ne laisse pas une app native tourner sur ces téléviseurs |

## Avant de commencer

- Un téléviseur Samsung connecté de 2017 ou plus récent.
- Un ordinateur Mac, Windows ou Linux sur le même réseau que le téléviseur,
  avec [Node.js](https://nodejs.org) 22 ou plus récent. `node --version`
  affiche la version.
- Un compte Samsung, du même type que celui que vous utilisez sur le
  téléviseur. Il est gratuit.
- L'adresse de votre ordinateur sur le réseau, par exemple `192.168.1.20`. Sur
  un Mac, elle se trouve dans **Réglages Système** > **Wi-Fi** > **Détails**.
  Sur Windows, exécutez `ipconfig`. Sur Linux, exécutez `hostname -I`.
  L'installeur l'affiche aussi.

## Activer le mode développeur sur le téléviseur

1. Sur le téléviseur, ouvrez **Applications**.

   Sur les téléviseurs de 2024 et plus récents, **Applications** est un onglet
   de la barre en haut de l'écran d'accueil.

2. Saisissez `1 2 3 4 5` avec la télécommande.

   Si votre télécommande n'a pas de touches numériques, appuyez sur la touche
   **123** pour afficher un pavé numérique à l'écran. Sur les téléviseurs de
   2024 et plus récents, faites d'abord défiler jusqu'aux paramètres en bas de
   **Applications**, puis saisissez le code.

3. Dans la fenêtre **Mode développeur**, activez **Mode développeur**.
4. Saisissez l'adresse de votre ordinateur comme adresse IP du PC hôte, puis
   sélectionnez **OK**.
5. Éteignez le téléviseur, puis rallumez-le.

Au redémarrage, **Mode développeur** s'affiche en haut de l'écran
**Applications**. Sinon, débranchez le téléviseur pendant 30 secondes, puis
rebranchez-le : quand **Instant On** est activé, la télécommande ne fait que
mettre le téléviseur en veille.

## Installer KROMA

L'installeur pose ses questions en anglais. Déplacez-vous avec les flèches et
répondez avec Entrée.

1. Dans un terminal, sur votre ordinateur, lancez l'installeur :

   ```bash
   npx @kromatv/installer
   ```

   La première fois, `npx` demande s'il peut télécharger l'installeur. Tapez
   `y`, puis Entrée. L'installeur affiche le nom KROMA et une courte aide.
   Pour l'arrêter à tout moment, appuyez sur Ctrl+C.

2. À la question **Which version of KROMA?**, choisissez **Stable**.
3. À la question **Which kind of TV?**, choisissez **Samsung**.

   L'installeur rappelle les réglages à faire sur le téléviseur, avec
   l'adresse de votre ordinateur. Vous les avez déjà faits dans
   [Activer le mode développeur sur le téléviseur](#activer-le-mode-développeur-sur-le-téléviseur).

4. À la question **Which TVs get KROMA?**, attendez que votre téléviseur
   apparaisse.

   L'installeur cherche les téléviseurs Samsung de votre réseau. Un téléviseur
   en mode développeur affiche **ready** et il est déjà coché. La barre
   d'espace coche ou décoche un téléviseur.

5. Appuyez sur Entrée pour installer.

   La première fois sur un téléviseur, l'installeur ouvre la page de connexion
   de Samsung dans votre navigateur, pour demander à Samsung le certificat de
   votre téléviseur.

6. Dans le navigateur, connectez-vous avec votre compte Samsung.

   Le navigateur affiche **Signed in**. L'installeur télécharge la dernière
   version de KROMA pour Samsung, la signe avec le certificat, l'envoie au
   téléviseur et la démarre. Sur un téléviseur de 2021 ou plus récent, c'est
   l'app native, le `.tpk`. Sur un téléviseur plus ancien, c'est l'app web, le
   `.wgt`, et l'installeur indique pourquoi.

KROMA apparaît dans **Applications** sur le téléviseur. Suivez
[Connecter le téléviseur à votre serveur](tv.md#connecter-le-téléviseur-à-votre-serveur).

Pour installer l'app web sur un téléviseur de 2021 ou plus récent, installez
avec l'adresse du téléviseur et `--web` :

```bash
npx @kromatv/installer install 192.168.1.62 --web
```

Remplacez `192.168.1.62` par l'adresse de votre téléviseur. L'installeur
retient l'app web pour ce téléviseur, et `update` la conserve. Utilisez
`--no-web` de la même façon pour revenir à l'app native.

Le certificat se trouve dans le dossier `.kroma/certificates/samsung` de votre
dossier personnel. Samsung le délivre pour un an. Conservez ce dossier : une
mise à jour de KROMA doit être signée avec le même certificat, sinon le
téléviseur la refuse. Pour ajouter un deuxième téléviseur, relancez
l'installeur, cochez ce téléviseur et connectez-vous à nouveau.

## Mettre à jour KROMA

Mettez à jour KROMA sur tous les téléviseurs où cet ordinateur l'a installé :

```bash
npx @kromatv/installer update
```

L'installeur ne demande rien. Il installe la dernière version, signée avec le
même certificat. Le téléviseur conserve l'adresse de votre serveur et reste
connecté à votre compte.

### Passer de l'app web à l'app native

Avant l'app native, tous les téléviseurs Samsung recevaient l'app web. Sur un
téléviseur de 2021 ou plus récent, la prochaine installation ou mise à jour
ajoute l'app native à côté. Ce sont deux apps distinctes : **Applications**
affiche alors deux vignettes KROMA, et l'app native demande une fois votre
serveur et votre connexion.

Quand l'app native fonctionne, supprimez l'app web : dans **Applications**,
maintenez enfoncée la touche de sélection sur l'ancienne vignette KROMA, puis
choisissez **Supprimer**.

## Facultatif : installer avec Tizen Studio

Tizen Studio est l'outil de développement de Samsung. Utilisez-le si vous
préférez vous passer de l'installeur de KROMA. Il remplace
[Installer KROMA](#installer-kroma) et
[Mettre à jour KROMA](#mettre-à-jour-kroma) ci-dessus. Il vous faut aussi le
fichier KROMA de votre téléviseur, sur
[kroma.tv/download](https://kroma.tv/download) ou sur la
[page des versions](https://github.com/kromatv/kroma/releases) :
`KROMA-tizen-VERSION.tpk` pour un téléviseur de 2021 ou plus récent,
`KROMA-tizen-VERSION.wgt` pour un téléviseur de 2017 à 2020. Il vous faut
enfin l'adresse de votre téléviseur, dans **Paramètres** > **Général** >
**Réseau** > **État du réseau** > **Paramètres IP** sur le téléviseur.

### Installer les outils de Samsung

Les outils en ligne de commande de Samsung, `tizen` et `sdb`, sont fournis avec
Tizen Studio.

1. Téléchargez Tizen Studio depuis la page
   [Installing TV SDK](https://developer.samsung.com/smarttv/develop/getting-started/setting-up-sdk/installing-tv-sdk.html)
   de Samsung, puis installez-le.
2. Dans le **Package Manager** qui s'ouvre à la fin, allez dans
   **Extension SDK** et installez **TV Extensions** et
   **Samsung Certificate Extension**.

   Depuis septembre 2025, Samsung exige Samsung Certificate Extension 2.0.74 ou
   plus récent. Les versions antérieures ne peuvent pas créer de certificats.

### Connecter l'ordinateur au téléviseur

1. Dans Tizen Studio, ouvrez **Tools** > **Device Manager**.
2. Sélectionnez **Remote Device Manager**, puis **+**.
3. Saisissez un nom et l'adresse du téléviseur, gardez le port `26101`, puis
   sélectionnez **Add**.
4. Activez l'interrupteur à côté du téléviseur.

Le téléviseur apparaît dans la liste des appareils, avec un nom comme
`UE55AU7172`.

### Créer le certificat dans Tizen Studio

Les téléviseurs Samsung n'installent que des applications signées avec un
certificat créé pour ce téléviseur. Vous le créez une fois, puis vous le
réutilisez pour chaque mise à jour.

1. Dans Tizen Studio, ouvrez **Tools** > **Certificate Manager**.
2. Sélectionnez **+**, puis **Samsung**, puis **TV**.
3. Saisissez un nom de profil, par exemple `kroma`.
4. Choisissez **Create a new author certificate**, saisissez un nom et un mot
   de passe, puis connectez-vous avec votre compte Samsung quand le navigateur
   s'ouvre.
5. Pour le certificat de distributeur, gardez le niveau de privilège par
   défaut. Vérifiez que la liste des appareils contient votre téléviseur :
   Tizen Studio lit son identifiant, appelé DUID, sur le téléviseur connecté.
   Le téléviseur l'affiche aussi dans **Paramètres** > **Assistance** >
   **Contacter Samsung**, sous **Unique Device ID**.
6. Sélectionnez **Finish**.

Conservez le certificat d'auteur et son mot de passe. Une mise à jour de KROMA
doit être signée avec le même certificat d'auteur, sinon le téléviseur la
refuse. Pour ajouter un deuxième téléviseur plus tard, modifiez le profil et
ajoutez ce téléviseur au certificat de distributeur.

La procédure officielle, avec des captures d'écran, se trouve sur la page
[Creating certificates](https://developer.samsung.com/smarttv/develop/getting-started/setting-up-sdk/creating-certificates.html)
de Samsung.

### Signer et installer KROMA

Le fichier que vous avez téléchargé est signé par KROMA. Signez-le à nouveau
avec votre propre certificat, puis envoyez-le au téléviseur. Dans un terminal,
dans le dossier où vous avez téléchargé le fichier, suivez les étapes de votre
fichier.

#### L'app native, `.tpk` (2021 ou plus récent)

1. Signez le fichier avec votre profil :

   ```bash
   ~/tizen-studio/tools/ide/bin/tizen package -t tpk -s kroma -- KROMA-tizen-VERSION.tpk
   ```

   Remplacez `kroma` par le nom de profil que vous avez choisi, et `VERSION`
   par la version indiquée dans le nom du fichier. La commande signe à nouveau
   le fichier sur place.

2. Installez-le sur le téléviseur :

   ```bash
   ~/tizen-studio/tools/ide/bin/tizen install -n KROMA-tizen-VERSION.tpk -- .
   ```

Sur Windows, exécutez les deux mêmes commandes dans l'**Invite de commandes**,
avec `C:\tizen-studio\tools\ide\bin\tizen.bat`.

#### L'app web, `.wgt` (2017 à 2020)

Sur macOS ou Linux :

1. Décompressez le fichier et supprimez ses signatures :

   ```bash
   mkdir kroma-tizen
   unzip -q KROMA-tizen-*.wgt -d kroma-tizen
   cd kroma-tizen
   rm -f author-signature.xml signature1.xml signature2.xml
   ```

2. Signez-le avec votre profil :

   ```bash
   ~/tizen-studio/tools/ide/bin/tizen package -t wgt -s kroma -- .
   ```

   Remplacez `kroma` par le nom de profil que vous avez choisi. La commande
   crée `KROMA.wgt` dans le dossier.

3. Installez-le sur le téléviseur :

   ```bash
   ~/tizen-studio/tools/ide/bin/tizen install -n KROMA.wgt -- .
   ```

Sur Windows, renommez le fichier en `.zip`, extrayez-le dans un dossier,
supprimez `author-signature.xml`, `signature1.xml` et `signature2.xml`, puis
exécutez les deux mêmes commandes `tizen` dans l'**Invite de commandes**,
depuis ce dossier, avec `C:\tizen-studio\tools\ide\bin\tizen.bat`.

KROMA apparaît dans **Applications** sur le téléviseur. Ouvrez-le, puis suivez
[Connecter le téléviseur à votre serveur](tv.md#connecter-le-téléviseur-à-votre-serveur).

### Mettre à jour avec Tizen Studio

Installez le nouveau `.tpk` ou `.wgt` de la même façon, signé avec le même
profil. Le téléviseur conserve l'adresse de votre serveur et reste connecté à
votre compte.

## Dépannage

### Le téléviseur n'apparaît pas dans l'installeur

Vérifiez que **Mode développeur** s'affiche en haut d'**Applications** sur le
téléviseur, et que le téléviseur et l'ordinateur sont sur le même réseau. Si
le téléviseur n'apparaît toujours pas, installez KROMA en donnant son
adresse :

```bash
npx @kromatv/installer install 192.168.1.62
```

Remplacez `192.168.1.62` par l'adresse de votre téléviseur. Elle se trouve dans
**Paramètres** > **Général** > **Réseau** > **État du réseau** >
**Paramètres IP** sur le téléviseur.

### `Invalid certificate chain with certificate in signature`

Certains téléviseurs affichent plutôt
`Invalid format of certificate in signature`.

Le paquet n'est pas signé avec un certificat créé pour ce téléviseur.
Redemandez à Samsung le certificat de ce téléviseur, puis installez à nouveau :

```bash
npx @kromatv/installer certificate 192.168.1.62
```

Remplacez `192.168.1.62` par l'adresse de votre téléviseur.

Avec Tizen Studio, cela arrive aussi avec le `.tpk` ou le `.wgt` tel que
téléchargé, ou avec un profil dont le certificat de distributeur ne contient
pas ce téléviseur. Signez-le à nouveau avec votre profil Samsung, comme dans
[Signer et installer KROMA](#signer-et-installer-kroma).

### Le téléviseur refuse le `.tpk`

Un téléviseur de 2020 ou plus ancien ne peut pas faire fonctionner l'app
native. L'installeur lui envoie l'app web quand il trouve l'année du
téléviseur. Sinon, il envoie l'app native, et le téléviseur la refuse.
Installez plutôt l'app web :

```bash
npx @kromatv/installer install 192.168.1.62 --web
```

Remplacez `192.168.1.62` par l'adresse de votre téléviseur.

### `Author certificate not match`

Un KROMA signé avec un autre certificat est déjà installé sur le téléviseur.
Cela arrive quand KROMA a été installé avec Tizen Studio, ou quand vous créez
un nouveau certificat après avoir installé KROMA. Si votre ordinateur a aussi
l'autre certificat, l'installeur signe KROMA à nouveau avec lui et l'installe.
Il retient ce certificat pour ce téléviseur.

Si l'erreur persiste, supprimez KROMA : dans **Applications**, maintenez
enfoncée la touche de sélection sur la vignette KROMA, puis choisissez
**Supprimer**. Installez à nouveau. Le téléviseur redemande votre serveur et
votre connexion.

### `nobody signed in to Samsung within five minutes`

Samsung envoie la connexion à l'ordinateur qui exécute l'installeur. La page de
connexion doit être ouverte dans un navigateur sur ce même ordinateur. Exécutez
à nouveau la commande, et connectez-vous dans les cinq minutes.

### L'ordinateur ne parvient pas à se connecter au téléviseur

Le mode développeur n'accepte qu'un seul ordinateur : celui dont vous avez
saisi l'adresse. Vérifiez que l'adresse dans la fenêtre **Mode développeur** du
téléviseur est l'adresse actuelle de votre ordinateur, et redémarrez le
téléviseur après l'avoir modifiée.

### KROMA a disparu du téléviseur

Une mise à jour du micrologiciel du téléviseur peut supprimer les applications
installées en mode développeur. Installez KROMA à nouveau, avec le même
certificat.

### L'installeur indique que le téléviseur n'a pas autorisé l'installation

Certains téléviseurs demandent une autorisation une fois par certificat. Dans
le **Device Manager** de Tizen Studio, faites un clic droit sur le téléviseur
et sélectionnez **Permit to install applications**, puis installez à nouveau.
