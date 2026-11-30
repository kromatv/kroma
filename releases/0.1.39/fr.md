## À faire

- Sauvegardez votre serveur avant la mise à jour, avec **Exporter** dans **Admin > Sauvegarde**. Elle retire de l'**Historique de lecture** les lectures que personne n'a vues, sans retour à l'ancienne version.
- Après la mise à jour, acceptez les mises à jour de modules en attente dans **Admin > Modules > Mises à jour**. D'ici là, ces modules ne démarrent pas.

## Nouveautés

### Un accueil choisi pour chaque profil
Sur le web, la TV et le téléphone, l'accueil compose des rangées comme **Pour vous** et **Parce que vous avez regardé** selon ce que chaque profil a vu et gardé. **Tendances** devient un top 10.

### Des profils pour les enfants
**Ajouter un profil Kids**, dans **Admin > Utilisateurs**, crée un profil sans mot de passe pour une tranche d'âge. Il ne voit que les titres de son âge et n'en sort que par le choix du profil.

### Huit langues de plus
Le coréen, l'allemand, l'espagnol, le japonais, le portugais du Brésil, le vietnamien, le chinois simplifié et l'arabe, écrit de droite à gauche, arrivent en bêta, dans **Langue de l'interface**.

### Les chapitres d'un film dans le lecteur
La barre de lecture est découpée aux chapitres du film et affiche leur nom quand vous la parcourez. Sur le web et la TV, **Chapitres**, dans les **Réglages** du lecteur, les liste pour y sauter.

### Une suggestion à la fin du film
Sur le web et la TV, le lecteur ne reste plus figé à la fin d'un film. Il vous propose un titre proche, avec son résumé et les boutons **Lecture** et **Accueil**, sans rien lancer tout seul.

### Les bandes-annonces dans votre langue
Sur le web et la TV, **Bande-annonce** lance celle du titre dans le lecteur KROMA : doublée dans votre langue, sinon sous-titrée, sinon en VO. Il faut le module Trailers sur le serveur.

## Corrections

- Une série ne disparaît plus de **Reprendre la lecture** quand vous finissez un épisode.
- Un film en pause ne repart plus tout seul, et ne se fige plus après une longue pause.
- Un remux ne se fige plus, et la reprise d'un film en cours ne charge plus indéfiniment.
- Un remux Blu-ray se lit jusqu'au bout au lieu de boucler sur les mêmes secondes.
- L'app TV joue la piste audio que vous avez choisie, et non celle du fichier.
- L'app Android se connecte à un serveur en http://, comme sur un réseau local.
- L'épisode suivant garde vos sous-titres complets, et le web reste en plein écran.
- Rechercher une série affiche la série elle-même, et non la liste de ses épisodes.
- **Lire sur le téléviseur** depuis une série lance l'épisode au lieu de ne rien faire.
- Des séries regroupées dans un sous-dossier ne fusionnent plus en une seule.

## Pour le propriétaire du serveur

- Votre serveur envoie chaque jour des statistiques anonymes à KROMA, désactivables dans **Admin > Général > Confidentialité**.
- **Admin > Migration** reprend un serveur Plex, Jellyfin ou Emby, avec ses utilisateurs, ce qu'ils ont vu, leurs favoris et leurs lectures.
- Activez **Sauvegardes automatiques** dans **Admin > Sauvegarde** : chaque nuit, le serveur se sauvegarde dans un dossier choisi et garde les sept dernières.
- Dans **Admin > Utilisateurs**, **Bibliothèques visibles** limite un membre à certaines bibliothèques, et **Réinitialiser l'accès** crée un lien de mot de passe.
- Sur la fiche d'un titre, **Modifier les informations** corrige son nom, sa distribution, ses studios et sa classification, et change ses images.
- À la maison, les apps joignent le serveur par son adresse locale, sans chiffrement. **Connexion directe à la maison**, dans **Admin > Réseau**, le désactive.
- Si un qBittorrent ou Transmission externe enregistre hors des bibliothèques, ajoutez son dossier à **Dossiers de téléchargement**, dans **Admin > Acquisition**.
- Les guides sont sur kroma.tv/docs. Un Synology ARM 64 bits (DSM 7.2 ou plus) a son paquet, et `npx @kromatv/installer` installe KROMA sur une TV Samsung.
