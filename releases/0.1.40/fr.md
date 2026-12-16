## À faire

- Après la mise à jour, ouvrez **Admin > Modules > Mises à jour** : une mise à jour de module qui demande plus que ce que vous avez accepté vous y attend.
- L'app pour Mac demande désormais un Mac à puce Apple (M1 et modèles plus récents). Sur un Mac Intel, gardez l'app installée, qui ne se met plus à jour, ou ouvrez KROMA dans un navigateur web.

## Nouveautés

### Toute l'administration dans l'app mobile
Si vous gérez le serveur, l'app pour téléphone et tablette regroupe désormais toute l'administration sous **Compte > Serveur**, pages des modules comprises. Sur tablette, le menu reste à côté de la page.

### Notez un titre depuis sa fiche
Sur le web, sur téléviseur et sur téléphone, la fiche d'un titre affiche **Lecture**, puis **Ma liste**, **Noter** et **Plus**. **Noter** propose **Pas pour moi**, **J'aime** et **J'adore**, et vos suggestions en tiennent compte.

### Chaque saison a son nom et son résumé
Sur le web, sur téléviseur et sur téléphone, une saison affiche son propre nom et son résumé au-dessus de ses épisodes, repris de son fichier season.nfo ou de TMDB.

### Dans l'app, la fiche s'ouvre sur son image
Sur téléphone et tablette, la fiche d'un titre s'ouvre sur une grande image fondue dans la page, avec le logo du titre s'il en a un. Les pages **Films** et **Séries** et le haut de l'accueil font de même.

### Un menu qui se replie
Sur le web, le menu de gauche se replie sur ses icônes et le reste sur cet appareil. Les pages d'administration y sont rangées par section.

### Une barre latérale sur tablette
Sur tablette, l'app remplace sa barre d'onglets par une barre latérale à gauche, et les pages profitent de la largeur de l'écran.

## Corrections

- Sur Android TV et Apple TV, la touche Retour de l'accueil quitte l'app.
- Hors réseau, l'app mobile garde votre session et lit vos téléchargements.
- Sur un téléphone partagé, chaque compte ne voit et ne supprime que ses téléchargements.
- Dans Safari sur iPhone, un seul toucher ouvre un titre d'une rangée.
- Dans les séries sombres, le générique de fin ne commence plus sur la dernière scène.
- Après une absence, l'accueil s'ouvre sans attendre que le serveur le prépare.
- La première ouverture d'une page d'affiches ne ralentit plus le reste du serveur.

## Pour le propriétaire du serveur

- Cette version corrige ce qu'un audit de sécurité a relevé : chaque compte n'atteint que ce qu'il peut voir, et un lien de **Connexion rapide** attend **Autoriser**.
- Un film ou un épisode sans image dans son dossier reprend celle de son fichier MKV ou MP4. Une image choisie à la main reste prioritaire.
- **Modifier les informations** règle aussi la durée, les pays et la langue originale d'un titre, et **Modifier les infos de la saison** le nom et le résumé d'une saison.
- **Emplacements**, dans **Admin > Modules**, choisit où chaque module apparaît dans l'app, et dans quel ordre. Le consentement d'installation liste ces emplacements.
- L'administration écrit en toutes lettres ce qu'elle affichait en codes : **Toutes les 15 minutes** pour une tâche, les pays et les langues par leur nom.
- Le HTTPS du serveur utilise un échange de clés post-quantique avec les navigateurs récents.
- Une analyse des médias interrompue par une mise à jour reprend cinq minutes après le redémarrage.
