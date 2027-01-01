# Voir qui est à l'écran et quelle musique passe

Pour le propriétaire d'un serveur. À la fin, le lecteur montre les acteurs de la
scène que vous regardez et la musique que vous entendez, sur tous vos appareils.
C'est gratuit, et rien sur vos films ne quitte votre serveur.

C'est une fonction en bêta : elle reste éteinte tant que vous ne l'allumez pas.

## Avant de commencer

- KROMA 0.1.42 ou plus récent sur le serveur et dans les applications.
- 300 Mo libres dans le dossier de données, pour la liste des musiques de films.
- Des films et des séries que KROMA a retrouvés sur TMDB. Sans cela, il n'a ni
  acteurs ni bande originale à comparer.

## L'allumer

1. Dans l'application web, ouvrez **Serveur** > **Fonctionnalités**.
2. Sous **Bêta**, allumez **À l'écran** et choisissez qui y a droit.

KROMA télécharge la liste des musiques de films, puis écoute chaque titre une fois.
Il travaille en arrière-plan et s'arrête dès que quelqu'un regarde : une grande
bibliothèque prend plusieurs nuits.

## Ajouter les acteurs

KROMA reconnaît les acteurs grâce à un module, car lire des visages demande plus au
processeur qu'écouter.

1. Ouvrez **Serveur** > **Modules** et cherchez **Visages**.
2. Appuyez sur **Installer**.

Le module télécharge une fois ce qu'il lui faut, environ 40 Mo, puis la tâche
**Acteurs à l'écran** lit vos titres. Sans ce module, le lecteur ne nomme que les
musiques.

## Vérifier que tout marche

1. Ouvrez **Serveur** > **Tâches** et lancez **Reconnaissance des chansons**.
2. Quand elle a lu un film, lancez ce film et mettez-le en pause.

Une ligne sous le titre dit qui est dans la scène et quelle musique passe. Appuyez
dessus pour la liste entière. Choisissez une personne pour voir toutes ses scènes,
ou une scène ou une musique pour y aller.

## Ce que KROMA sait nommer

- Une musique est nommée si elle est sur un album de la bande originale du film ou
  de la série, même sous les dialogues. Celle qu'aucun album ne contient ne l'est
  pas.
- Un acteur est nommé si son visage est assez grand et ressemble à sa photo sur
  TMDB. Dans le doute, KROMA ne nomme personne.
- La liste des musiques de films est un seul fichier, le même pour tous les
  serveurs. Elle vient de [MusicBrainz](https://musicbrainz.org) et
  d'[AcoustID](https://acoustid.org). Votre serveur télécharge le fichier entier et
  cherche dedans chez vous.

## Dépannage

### Un film n'a pas de ligne sous son titre

KROMA ne l'a pas encore lu, ou n'y a rien trouvé. Ouvrez **Serveur** > **Tâches** et
regardez le dernier passage de **Reconnaissance des chansons** et d'**Acteurs à
l'écran**.

### Il manque les acteurs

Vérifiez que le module **Visages** est installé et tourne, sous **Serveur** >
**Modules**. Lancez ensuite la tâche **Acteurs à l'écran**.

## Pour continuer

- [Référence de configuration](configuration.md)
- [Dépannage](troubleshooting.md)
