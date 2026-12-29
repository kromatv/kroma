# Installer KROMA sur un Steam Deck

Ce guide installe l'application TV de KROMA sur un Steam Deck, dans votre
bibliothèque Steam, en cinq minutes environ. Elle est faite pour le Deck : elle
occupe tout l'écran en mode Jeu, répond aux boutons du Deck et à son écran
tactile, et se met à jour toute seule.

> [!IMPORTANT]
> L'application est toute récente. Elle n'est pour l'instant que dans le canal
> **canary**, celui de la version la plus fraîche de KROMA. Si quelque chose ne
> marche pas, dites-le-nous dans les
> [issues](https://github.com/kromatv/kroma/issues).

## Avant de commencer

- Un Steam Deck, LCD ou OLED, avec SteamOS 3.8 ou une version ultérieure. En
  mode Jeu, **Paramètres** > **Système** affiche la version.
- Un serveur KROMA que votre Deck peut joindre. Voir
  [Installer KROMA](README.md).

## Télécharger l'application

1. Maintenez le bouton d'alimentation du Deck, puis sélectionnez **Basculer
   vers le bureau**. Le Deck affiche son bureau.
2. Ouvrez Firefox depuis la barre en bas de l'écran. S'il n'est pas sur le
   Deck, la même icône l'installe d'abord.
3. Ouvrez
   [kroma.tv/fr/download?channel=canary](https://kroma.tv/fr/download?channel=canary).
4. Dans la partie TV, sélectionnez **Steam Deck**, puis le bouton de
   téléchargement.

Le fichier s'appelle `KROMA-VERSION-x86_64.AppImage`. Il va dans le dossier des
téléchargements.

Sur le bureau, le pavé tactile droit déplace le pointeur et la gâchette droite
clique. Pour afficher le clavier, appuyez en même temps sur le bouton **Steam**
et sur **X**.

## Installer

1. Ouvrez le dossier des téléchargements, puis le fichier de KROMA. Le Deck
   demande s'il faut le lancer.
2. Sélectionnez **Lancer** (**Launch**). Un avertissement annonce que cela va
   démarrer le programme.
3. Sélectionnez **Continuer** (**Continue**). KROMA propose de s'installer et de
   rejoindre votre bibliothèque Steam.
4. Sélectionnez **Install**. Steam s'ouvre s'il était fermé, et un message
   annonce que KROMA est installé.
5. Sur le bureau, ouvrez **Return to Gaming Mode**.

KROMA est dans votre bibliothèque Steam, dans l'onglet **Non Steam**. Vous pouvez
supprimer le fichier téléchargé : l'application a sa propre copie.

## Lancer KROMA

1. En mode Jeu, ouvrez votre **Bibliothèque**, puis l'onglet **Non Steam**.
2. Sélectionnez **KROMA**, puis **Jouer**.

KROMA cherche votre serveur. Suivez
[Connecter le téléviseur à votre serveur](tv.md#connecter-le-téléviseur-à-votre-serveur),
puis [Se connecter sur le téléviseur](tv.md#se-connecter-sur-le-téléviseur) : le
Deck se connecte comme un téléviseur, avec votre téléphone ou un code.

| Commande | Action |
| --- | --- |
| Croix directionnelle ou stick gauche | Se déplacer |
| A | Sélectionner |
| B | Retour |
| X | Lecture ou pause |
| L1, L2 | Reculer |
| R1, R2 | Avancer |
| Écran tactile | Toucher ou faire défiler |

Pour fermer KROMA, appuyez sur le bouton **Steam**, puis sélectionnez
**Quitter le jeu**.

## Regarder sur un téléviseur

Posez le Deck sur une station d'accueil reliée au téléviseur. KROMA suit la
taille de l'écran, jusqu'à la 4K. Les boutons du Deck et toute manette associée
fonctionnent de la même façon.

## Mettre à jour KROMA

Vous n'avez rien à faire. Au lancement, KROMA cherche une version plus récente
et la télécharge pendant que vous l'utilisez. Elle sert au lancement suivant.
Votre serveur et votre connexion sont conservés.

## Désinstaller KROMA

1. Passez sur le bureau, comme dans
   [Télécharger l'application](#télécharger-lapplication).
2. Dans le menu des applications, faites un clic droit sur **KROMA**, puis
   sélectionnez **Remove KROMA**.
3. Dans Steam, faites un clic droit sur **KROMA**, puis sélectionnez **Gérer** >
   **Supprimer de la bibliothèque ce jeu non Steam**.

## Dépannage

### KROMA n'est pas dans la bibliothèque Steam

Steam n'a pas répondu pendant l'installation. Sur le bureau, ouvrez le menu des
applications, faites un clic droit sur **KROMA**, puis sélectionnez
**Add to Steam**.

### Les boutons ne font rien

KROMA a reçu la configuration d'un clavier. En mode Jeu, sélectionnez **KROMA**
dans votre bibliothèque, ouvrez les **Paramètres du contrôleur**, puis
choisissez le modèle **Manette**.

### KROMA ne trouve pas le serveur

Le Deck et le serveur sont sur des réseaux différents, ou le serveur utilise un
autre port que `4040`. Saisissez l'adresse du serveur dans KROMA, par exemple
`192.168.1.50:4040`.

### Un autre problème

KROMA garde le journal de ses deux derniers lancements. Sur le bureau, faites un
clic droit sur **KROMA** dans le menu des applications, puis sélectionnez
**Open the logs of KROMA**. Joignez `log.txt` quand vous
[signalez le problème](https://github.com/kromatv/kroma/issues), ou
`log.previous.txt` si vous avez relancé KROMA depuis.

## Étapes suivantes

- [Téléviseurs](tv.md) pour en savoir plus sur la connexion au serveur et au compte.
- [Ordinateurs](desktop.md) pour l'application de bureau, sur vos autres
  ordinateurs.
