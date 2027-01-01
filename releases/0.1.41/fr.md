## À faire

- Sur un téléphone Android, l'app 0.1.40 se ferme dès son ouverture. Mettez-la à jour depuis Google Play, ou installez le fichier de la 0.1.41 par-dessus. L'app Android TV n'est pas touchée.
- L'app 0.1.40 d'un téléviseur Samsung ou LG peut ne pas s'ouvrir, selon le pays réglé sur le téléviseur. Depuis l'ordinateur qui l'a installée, lancez `npx @kromatv/installer update`.

## Nouveautés

### KROMA s'ouvre et démarre bien plus vite
L'app mobile et le web montrent l'accueil sans attendre le serveur, et un téléviseur ouvre ses pages plus vite. Sur le web, loin du serveur, un film démarre en moins de 2,5 secondes en test, contre 6.

### Vos prochains épisodes, déjà sur le téléphone
Dans les réglages de l'app mobile, **Téléchargements automatiques** prend vos prochains épisodes en Wi-Fi, app ouverte. Sur iPhone, l'écran verrouillé et la Dynamic Island affichent le temps restant.

### Envoyez un film avec un simple lien
Sur le web et dans l'app mobile, **Plus > Partager** envoie un lien qui ouvre le titre dans l'app KROMA d'un proche, s'il a un compte sur votre serveur. Les invitations s'y ouvrent aussi.

### Après un film, la suite de sa saga
La page d'un film propose d'abord le reste de sa saga, puis des films aux mêmes thèmes et du même genre. À la fin d'un film, KROMA vous propose la suite, si vous ne l'avez pas vue.

### Un Kromie en photo, et sur l'icône de l'app
**Choisir un avatar** propose 72 portraits des Kromies, les mascottes de KROMA. Sur mobile, Apple TV et Android TV, **Icône de l'app**, dans les réglages, change aussi l'icône de KROMA.

### Sur téléviseur, tout se lit depuis le canapé
Les textes sont plus grands sur chaque écran et dans le lecteur. Avec Retour, vous retrouvez l'affiche que vous veniez d'ouvrir, et non plus le haut de la page.

## Corrections

- Sur Android, l'app ne se ferme plus dès l'ouverture, ni quand un son s'estompe.
- Sur Windows, Linux et Steam Deck, l'app ne joue plus les films sans leur image.
- Sur Samsung et LG, l'app s'ouvre quel que soit le pays réglé sur le téléviseur.
- Sur Apple TV, la recherche répond à OK : une lettre s'écrit, un titre s'ouvre.
- Un film laissé en cours ne repart plus du début, même téléchargé sur le téléphone.
- Sur Google Cast, un film sous-titré s'affiche, et garde sa position téléphone en veille.
- Un téléviseur ne déconnecte plus votre profil quand le serveur redémarre.
- L'app mobile retient la piste audio et les sous-titres choisis, même après sa fermeture.
- Sans réseau, l'app mobile mène à vos téléchargements au lieu d'afficher une erreur.
- Sur TV, un film DTS (Samsung, LG) se lance, et un film HDR (Android TV) n'est plus noir.

## Pour le propriétaire du serveur

- Dans **Admin > Stockage**, **Vider maintenant** n'efface plus les photos de profil ni les images que vous avez choisies. La page s'ouvre aussi sans attendre.
- **Admin > Fonctionnalités** permet d'essayer, à quelques-uns ou tous ensemble, ce qui n'est pas fini, comme le nouvel accueil et les nouvelles pages de film.
- **Admin > Page d'accueil** masque les sections dont vous ne voulez pas et range les autres, pour tous les comptes et sur tous les appareils.
- Une bibliothèque peut avoir sa langue : **Langue des fiches**, dans **Admin > Sources**, choisit celle de ses titres, de ses résumés et de ses affiches.
- Dès la prochaine mise à jour, une version qui ne démarre pas sur Synology ou avec Docker rend sa place à la précédente, avec vos données.
- Le serveur répond dès son démarrage, sans attendre ses modules. Avec Docker, il peut aussi convertir un film sur une puce graphique AMD.
- **Admin > Modules** se parcourt comme un magasin d'apps, avec des images et les nouveautés de chaque module. Vous pouvez aussi revenir à une version antérieure.
- Sur le web, **Modifier les visuels** propose les affiches, fonds et logos de TMDB. KROMA lit aussi les bannières d'une série et ses noms de saisons venus de Kodi.
