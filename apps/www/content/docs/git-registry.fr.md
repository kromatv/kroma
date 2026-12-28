# Créer votre propre registre de modules

Un registre est la liste où un serveur KROMA trouve des modules à installer.
N'importe quel dépôt Git public peut en être un. Ce guide s'adresse à vous si
vous avez écrit un module et voulez que d'autres l'installent : à la fin, vous
avez une seule adresse à partager, et chaque serveur qui l'ajoute propose vos
modules et leurs mises à jour. Vous n'hébergez rien.

## Avant de commencer

- Un module qui fonctionne sur votre propre serveur. Si vous n'en avez pas
  encore, commencez par
  [écrire votre premier module](../modules/first-module.md) (en anglais).
- `@kromatv/sdk` 0.1.41 ou plus récent dans le `package.json` du module.
- [Git](https://git-scm.com/downloads), et [Bun](https://bun.sh) pour lancer la
  commande `kroma`.
- Pour GitHub : un compte gratuit, et la
  [ligne de commande GitHub](https://cli.github.com), connectée avec
  `gh auth login`.

## Choisir le dépôt

Le registre est une branche nommée `kroma-registry`, que la commande `kroma`
écrit pour vous. Elle peut se trouver à deux endroits :

- **Dans le dépôt du module.** À choisir pour un seul module, ou pour
  [plusieurs modules rangés dans le même dépôt](#facultatif--garder-plusieurs-modules-dans-un-seul-dépôt).
  Ils vont tous dans le même registre.
- **Dans un dépôt à part.** À choisir quand vos modules sont dans plusieurs
  dépôts et que vous voulez partager une seule adresse pour tous.

Le dépôt doit être public, car les serveurs le lisent sans compte.

## Créer le registre sur GitHub

1. Si le module n'est pas encore sur GitHub, faites-en un dépôt public, depuis
   son dossier :

   ```bash
   git add --all
   git commit --message "First version"
   gh repo create kroma-notes --public --source . --push
   ```

   Remplacez `kroma-notes` par le nom de votre choix.

2. Regardez ce qui sera publié. Cette commande n'écrit rien :

   ```bash
   bun run kroma publish --dry-run
   ```

3. Publiez :

   ```bash
   bun run kroma publish
   ```

   KROMA compile le module, le signe, le dépose dans une release du dépôt et
   écrit le registre. La sortie se termine ainsi :

   ```
   registry: https://github.com/acme/kroma-notes
     add it under Admin > Modules > Registries
     on a KROMA before 0.1.41, add https://raw.githubusercontent.com/acme/kroma-notes/kroma-registry/registry.json instead
     signed with ed25519-11qYAYKxCrfVS/7TyWQHOg7hcvPapiMlrwIaaPcHURo=
     write that key in your README, so an operator can compare it
   ```

4. Copiez le fichier `~/.config/kroma/signing-key.pem` en lieu sûr, par exemple
   dans un gestionnaire de mots de passe. Le premier `kroma publish` le crée.

> [!WARNING]
> Ce fichier est votre signature. Quiconque le possède peut publier un module
> en votre nom, et un serveur qui a installé votre module n'accepte que les
> mises à jour signées avec lui. Ne le mettez jamais dans un dépôt.

### Facultatif : garder plusieurs modules dans un seul dépôt

Un dépôt peut contenir autant de modules que vous voulez, chacun dans son
dossier. Ils ont en commun un registre, une clé et une version du SDK, et
d'autres personnes peuvent y ajouter les leurs par une pull request.

1. Créez le dépôt, puis ajoutez-y un module, autant de fois que vous voulez :

   ```bash
   bunx @kromatv/sdk init kroma-modules
   cd kroma-modules
   bun run kroma create com.acme.notes
   bun run kroma create com.acme.diary
   ```

   Remplacez ces noms par les vôtres. Chaque module a son propre dossier,
   `modules/com.acme.notes`.

2. Essayez-en un sur un serveur :

   ```bash
   bun run kroma dev modules/com.acme.notes
   ```

3. Publiez le dépôt en suivant les étapes ci-dessus, depuis son dossier
   principal. `kroma publish` publie tous les modules, chacun dans sa propre
   release.

Ensuite, laissez GitHub publier. Le dépôt contient un workflow **Publish**, qui
ne publie que les modules modifiés et écrit lui-même leur nouvelle version.
Voir
[Plusieurs modules dans un dépôt](../modules/publishing.md#several-modules-in-one-repository)
(en anglais).

### Facultatif : réunir plusieurs dépôts dans un registre

1. Créez le dépôt public qui contiendra le registre :

   ```bash
   gh repo create acme/kroma-modules --public --add-readme
   ```

   Remplacez `acme` par votre nom sur GitHub.

2. Dans le dossier de chaque module, publiez vers ce dépôt :

   ```bash
   bun run kroma publish --repo acme/kroma-modules
   ```

   Chaque lancement ajoute son module et garde ceux qui y sont déjà.

## Créer le registre sur GitLab, Codeberg, Gitea, Forgejo ou Bitbucket

`kroma publish` ne fonctionne qu'avec GitHub. Sur un autre site, écrivez le
registre dans un dossier, puis envoyez ce dossier vous-même.

1. Trouvez l'adresse qu'auront vos fichiers, avec le nom de votre compte et
   celui de votre dépôt :

   | Site | Adresse des fichiers |
   | --- | --- |
   | GitLab | `https://gitlab.com/acme/kroma-notes/-/raw/kroma-registry` |
   | Codeberg, Gitea, Forgejo | `https://codeberg.org/acme/kroma-notes/raw/branch/kroma-registry` |
   | Bitbucket | `https://bitbucket.org/acme/kroma-notes/raw/kroma-registry` |

2. Dans le dossier du module, compilez-le et écrivez le registre avec cette
   adresse :

   ```bash
   bun run kroma build
   bun run kroma registry --sign --base https://gitlab.com/acme/kroma-notes/-/raw/kroma-registry
   ```

   Le premier lancement crée votre clé, `~/.config/kroma/signing-key.pem`.
   Gardez-en une copie en lieu sûr.

3. Envoyez le dossier sur la branche `kroma-registry` :

   ```bash
   cd dist/registry
   git init --initial-branch kroma-registry
   git add --all
   git commit --message "Publish the registry"
   git push --force https://gitlab.com/acme/kroma-notes.git kroma-registry
   ```

   Remplacez la dernière adresse par celle qui sert à cloner votre dépôt.

Cette branche ne contient que la dernière version. Refaites les étapes 2 et 3 à
chaque version.

## Vérifier que tout fonctionne

1. Dans KROMA, ouvrez **Serveur** > **Modules** > **Registres**, puis
   sélectionnez **Ajouter un registre**.

2. Tapez l'adresse du dépôt, puis sélectionnez **Vérifier**. KROMA montre vos
   modules, et **Tous les modules sont signés avec cette clé**, avec votre clé
   en dessous. Ce doit être celle que la commande a affichée.

3. Sélectionnez **Ajouter**. Vos modules sont maintenant dans **Découvrir**.

Pour un serveur Git à vous, tapez l'adresse qui sert à cloner le dépôt, celle
qui se termine par `.git`.

## Le partager

Écrivez l'adresse et la clé dans le README du dépôt :

```markdown
## Installer

Dans KROMA, ouvrez **Serveur** > **Modules** > **Registres** et ajoutez
`https://github.com/acme/kroma-notes`.

KROMA montre la clé qui signe les modules. Ce doit être :
`ed25519-11qYAYKxCrfVS/7TyWQHOg7hcvPapiMlrwIaaPcHURo=`
```

Remplacez les deux par les vôtres. C'est la clé qui prouve que les modules
viennent de vous : publiez-la aussi ailleurs, par exemple sur votre site.

Un serveur plus ancien que KROMA 0.1.41 ne sait pas lire l'adresse d'un dépôt.
Donnez-lui celle du fichier :
`https://raw.githubusercontent.com/acme/kroma-notes/kroma-registry/registry.json`.

## Publier une mise à jour

1. Dans `module.json`, écrivez le numéro suivant à la ligne `version`.
2. Publiez de nouveau, avec la même commande que la première fois.

Les serveurs qui ont le module proposent alors la mise à jour. GitHub peut
encore donner l'ancienne liste pendant cinq minutes : laissez-lui ce temps. Une
version déjà publiée ne change jamais : `kroma publish` la refuse et demande un
nouveau numéro.

## Facultatif : publier depuis GitHub Actions

Un module créé avec `kroma create` contient un workflow **Publish**, qui le
compile et le publie sur GitHub. Il garde la clé à l'écart du code qu'il
compile et des pull requests. Voir
[Publier depuis GitHub Actions](../modules/publishing.md#publish-from-github-actions)
(en anglais).

## Facultatif : être proposé à tout le monde

Chaque serveur KROMA a un registre **Communauté** que son propriétaire peut
activer. Pour y figurer, ouvrez une pull request : voir
[Figurer sur modules.kroma.tv](../modules/publishing.md#list-it-on-moduleskromatv)
(en anglais).

## Dépannage

### Impossible de lire un catalogue à cette adresse

Le serveur n'a trouvé aucun registre dans le dépôt. Vérifiez que :

- le dépôt est public : ouvrez son adresse dans une fenêtre de navigation
  privée ;
- il a une branche nommée `kroma-registry`, avec un fichier `registry.json`.
  Sinon, `kroma publish` n'a pas encore été lancé, ou s'est arrêté sur une
  erreur ;
- l'adresse commence par `https://`.

### Non signé, alors que les modules de ce registre doivent l'être

Depuis un dépôt Git, KROMA n'installe que des modules signés. `kroma publish`
signe de lui-même. Si vous avez écrit le registre avec `kroma registry`,
relancez la commande avec `--sign`, puis envoyez de nouveau le dossier.

### Signé avec une autre clé que celle de ce registre

Le module a été signé avec une nouvelle clé, le plus souvent parce qu'il a été
publié depuis un autre ordinateur. Copiez votre premier `signing-key.pem` vers
`~/.config/kroma/signing-key.pem` sur cet ordinateur, écrivez une nouvelle
`version`, puis publiez de nouveau.

Si la première clé est perdue, prévenez les personnes qui utilisent votre
registre. Elles doivent retirer le registre, désinstaller le module, puis
ajouter et installer les deux de nouveau.

### La version est déjà publiée avec un autre contenu

Le code a changé, mais pas la `version` de `module.json`. Écrivez une nouvelle
version, puis publiez de nouveau.

## Étapes suivantes

- [Tout ce que fait `kroma publish`](../modules/publishing.md) (en anglais)
- [Comment un serveur lit et vérifie un registre](../module-registries.md) (en
  anglais)
