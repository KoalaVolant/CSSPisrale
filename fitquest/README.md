# Sport Quest V2.6 — installation GitHub Pages

Application indépendante de Todo Quest, en français, HTML/CSS/JavaScript.
Aucune compilation requise.

## 1. Publier les fichiers

1. Décompresser l'archive directement dans le répertoire Fit Quest de ton dépôt GitHub (par exemple /fitquest/).
2. Conserver les fichiers `index.html`, `app.js`, `v2.js`, `catalogue.js`, `firebase-config.js`, `sync.js` au même niveau. `.nojekyll` peut être placé à la racine du dépôt GitHub Pages.
3. Activer GitHub Pages depuis les paramètres du dépôt si nécessaire. Ouvrir l'URL HTTPS de l'application.
4. Ne pas remplacer le répertoire Todo Quest. La V2 reprend les données V1 de Fit Quest sur le même domaine et dans le même navigateur. Si le domaine change, exporter le JSON dans V1 puis importer dans V2.

## 2. Firebase mutualisé avec Todo Quest (V2.1)

La configuration Web du projet Todo Quest est déjà incluse dans firebase-config.js. La connexion utilise le même compte Google. Aucun nouveau projet ni compte Firebase n'est nécessaire.

**IMPORTANT : ne pas remplacer les règles Firestore existantes.** Les données sont isolées :

- Todo Quest : `users/{uid}`
- Fit Quest : `fitQuestUsers/{uid}`

1. Dans la console Firebase du projet Todo Quest, ouvrir Firestore Database → Rules.
2. Faire une copie des règles existantes avant toute modification.
3. Ajouter **uniquement** le bloc `match /fitQuestUsers/{uid}` fourni dans `REGLES-FIRESTORE-A-AJOUTER.txt` à l'intérieur du bloc existant `match /databases/{database}/documents`. Garder toutes les autres règles. Vérifier qu'aucune règle wildcard plus large n'accorde un accès inapproprié ; les règles Firestore se combinent par OU. Publier.
4. Si Fit Quest est hébergé sur coderps.xyz comme Todo Quest, le domaine est probablement déjà autorisé. Sinon, vérifier Authentication → Settings → Authorized domains.
5. Fit Quest → Réglages → Se connecter avec Google. Choisir le compte utilisé dans Todo Quest. Vérifier que le statut est « Décision nécessaire » pour la première sauvegarde : cliquer « Envoyer ma copie locale » pour créer le document Fit Quest. Sur les autres appareils, conserver la copie cloud si nécessaire.

Ne jamais ajouter de mot de passe, clé de compte de service ou jeton administrateur au dépôt. La connexion Google et les règles Firestore sécurisent les données, pas les identifiants Web.

Si tu souhaites employer un autre projet, le champ de configuration Web de Fit Quest peut aussi être utilisé. Dans la configuration livrée, le compte Google est le mode de connexion.

### Sécurité et synchronisation

- Un document privé `fitQuestUsers/{uid}` par utilisateur, Firebase Authentication et règles à ajouter au projet partagé.
- Les identifiants de configuration Web ne sont pas un secret administrateur : ne pas mettre de secrets dans le dépôt. Les règles Firestore sont indispensables.
- La synchronisation automatique utilise des transactions et un numéro de révision. Si les deux appareils ont modifié les données depuis la dernière synchronisation, aucun écrasement automatique : exporter localement et choisir la copie à conserver.
- La copie locale est disponible même si le réseau tombe ; les écritures Firebase sont réessayées lorsqu'une connexion revient ou sur commande. L'application n'est pas une PWA hors ligne complète : l'ouverture/rechargement sans accès au site peut dépendre du cache du navigateur.
- Les données restent localement sur le navigateur même après déconnexion. Ne pas utiliser un ordinateur partagé sans retirer la copie locale (déconnexion puis réinitialisation).
- La synchronisation conserve un document JSON jusqu'à 850 ko. Faire régulièrement des exports JSON. L'application ne fusionne pas automatiquement les conflits.
- Si un autre utilisateur a accès au dépôt GitHub, il peut lire le code source public, pas les entrées privées stockées dans Firestore si les règles sont correctement déployées.

Sources officielles :
- https://firebase.google.com/docs/web/alt-setup
- https://firebase.google.com/docs/auth/web/google-signin
- https://firebase.google.com/docs/firestore/security/rules-structure
- https://firebase.google.com/docs/firestore/quickstart
- https://firebase.google.com/docs/firestore/security/get-started

## 3. Nouveautés V2

- Catalogue de 100 exercices (17 genoux, 28 renforcement, 14 mobilité, 14 danse, 9 cardio doux, 6 étirements, 4 équilibre, 4 fitness, 4 ludique). Les mouvements existants sont issus du catalogue Todo Quest V87 ; sélection sans mouvements de niveau difficile. Filtres, conseils, niveau, favoris (plus fréquents), éviter (exclus), ajout personnalisé.
- Générateur : mini-flemme 1 exercice, mini-séance 3 exercices, séance longue 4–10 exercices (10–15 min suggérées) ; thème, niveau, remplacement individuel. Les activités sont enregistrées avec le temps réel et seulement les exercices cochés.
- Programmes : choix dans le catalogue, modèles prêts à utiliser, lancement en un clic, création depuis une proposition générée.
- Jeux actifs : Just Dance et Ring Fit Adventure ; choix ou tirage.
- Balades : liste de destinations modifiable, valeurs de départ reprises de la configuration par défaut de Todo Quest, cycle de 14 jours ancré au lundi 05/01/2026 (7/14/28 jours réglables), durée réelle et pas facultatifs.
- Le tableau de bord présente les objectifs configurés et leur progression réelle avec une suggestion expliquée. Les fréquences par défaut sont 2 séances simples, 1 modérée, 1 soutenue et 1 jeu par semaine, 1 balade par cycle ; 0 désactive un objectif.
- Repas : déjeuner et dîner uniquement dans l'interface, anciennes évaluations V1 conservées dans les exports. La roue est indépendante.
- Hydratation : prise horodatée, type et volume, raccourcis verre/gourde configurables, modification, suppression, répartition, bilan 7 jours. Le repère de volume est facultatif, aucun point lié à la quantité.
- Quêtes : ponctuelles (échéance facultative), quotidiennes, hebdomadaires (lundi), mensuelles et annuelles, renouvellement sur la période de calendrier. Les quêtes ponctuelles restent validées.
- Poids : mesure datée facultative, historique, courbe descriptive, visibilité optionnelle sur l'accueil. Repère de poids facultatif à partir de V2.5 ; ni projection, ni objectif de vitesse, ni XP liés aux mesures.
- Compétences RPG : Force, Genoux, Endurance, Mobilité, Danse, Équilibre, Nutrition, Régularité, Récupération. Elles représentent l'activité enregistrée, pas un test de condition physique. L'XP sportive quotidienne est répartie entre les compétences associées aux catégories réellement effectuées. Un nombre de séances ou une durée supplémentaire le même jour ne multiplie pas les points sportifs. Les repas renseignés valent tous autant. Les barèmes sont ajustables et recalculent l'historique.
- Export/import JSON compatibles V1. Les anciennes données sont migrées sans suppression du stockage V1.

## 4. Vérifications

- Syntaxe JavaScript et archive OK.
- Test navigateur : saisie repas et boissons, mini-séance partielle, jeu actif, balade avec pas, catalogue 100 entrées et filtre, modèle de programme, roue, quête mensuelle, poids et persistance après actualisation.
- Synchronisation : logique d'initialisation, écriture automatique, lecture distante, conflit et résolution testées via simulation de l'API Firebase. Le test réel multi-appareils nécessite ton projet, le compte et les règles déployées.
- La configuration Web Firebase publique de Todo Quest est reprise ; aucune donnée de Todo Quest ni aucun jeton privé ne sont intégrés. La connexion Google et les règles de production restent à vérifier auprès du projet.

## 5. Précautions relatives aux mouvements

Les exercices sont des idées de mouvements, et non un programme de rééducation. Choisir des mouvements confortables, utiliser un appui stable, arrêter en cas de douleur et demander un avis professionnel si nécessaire. Les références du catalogue concernent des familles de mouvements, pas une prescription individuelle.

- https://www.nhs.uk/live-well/exercise/strength-exercises/
- https://www.nhs.uk/live-well/exercise/sitting-exercises/
- https://www.nhs.uk/live-well/exercise/flexibility-exercises/
- https://www.nhs.uk/live-well/exercise/balance-exercises/

## Nouveautés V2.3

- 12 séances prêtes, 4 niveaux de difficulté relative : très doux, facile, modéré et intense/soutenu.
- Lancement direct ou tirage automatique ; en mode doux, le tirage propose uniquement les séances très douces. Les mouvements marqués « Éviter » sont écartés.
- Séance guidée étape par étape, chrono facultatif, pauses suggérées, tours, retour au calme pour les circuits les plus longs. Arrêt et bilan partiel possibles.
- 106 exercices : les 100 fiches V2.2 sont conservées, 6 mouvements combinés sans saut sont ajoutés.
- Le générateur, les programmes personnels, le format de sauvegarde V2 et Firebase restent compatibles. Depuis V2.4, un bonus quotidien non cumulable distingue les circuits modérés et soutenus.
- Ces circuits sont des suggestions générales, pas une rééducation du genou ni une obligation d’effort maximal. Références générales : https://www.nhs.uk/live-well/exercise/physical-activity-guidelines-for-adults-aged-19-to-64/ et https://www.nhs.uk/live-well/exercise/how-to-warm-up-before-exercising/ .

## Nouveautés V2.4

- Objectifs hebdomadaires indépendants : simples (2 par défaut ; l’ancien réglage est conservé), modérées (1), intenses/soutenues (1). Tous sont ajustables ou désactivables dans Réglages. Les balades et jeux actifs restent séparés.
- XP sportive de base inchangée (30 par défaut), bonus modéré +10 et soutenu +20 par défaut, configurables. Une seule base par jour, meilleur bonus de la journée uniquement. Même répartition de l’XP sportive dans les compétences.
- Classification des séances guidées par niveau dès qu’un mouvement de circuit a été validé, même lors d’un arrêt anticipé. Un échauffement seul est simple. Les séances V2.3 dont nom et exercice du circuit correspondent sont reconnues ; les autres séances générées ou programmes non classés restent simples.
- Historique et objectifs identifient les niveaux. Le compteur et les bonus mesurent des choix de circuit, pas la condition physique.
- Aucun changement de règles Firebase, de collection, ni de version de sauvegarde.

## Nouveautés V2.5

- Même application sur PC et téléphone. Le design s’adapte à la taille de l’écran, avec une navigation en bas sur téléphone, de grands boutons et un mode séance dédié.
- Installation sur l’écran d’accueil : Réglages → Version mobile → Installer sur le téléphone. La version PWA repose sur HTTPS. Le service worker ne met en cache que les ressources publiques de l’application, et non les données Firebase. La synchronisation cloud nécessite une connexion.
- Maintien facultatif de l’écran allumé lorsque le navigateur le prend en charge. La séance guidée en cours est conservée dans l’onglet pour survivre à un simple rechargement, et non synchronisée avant validation.
- Poids : repère de départ, dernière mesure, objectif personnel facultatif, historique descriptif. Aucune échéance, prévision, recommandation de perte ou récompense liée au poids.
- Reprendre To Do Quest importe seulement les repères et mesures de poids existants, à partir du navigateur même domaine ou de son export JSON. Les dates déjà présentes et les repères Sport Quest ne sont pas écrasés. Aucun poids personnel n'est inclus dans le code public.
- Pour conserver le lien fourni dans le correctif Todo Quest, le chemin d’hébergement proposé est /fitquest/index.html. Si tu utilises un autre dossier, adapte le lien. La clé de stockage et le document Firebase restent inchangés.

## Nouveautés V2.6

- Onglet Poids indépendant accessible depuis la navigation PC et mobile, sans rien activer dans Réglages.
- Saisie directe d’une pesée, du poids de départ et du poids cible, historique visible, graphique des mesures et import des repères Todo Quest. Les données existantes restent compatibles.
- Le lien Todo Quest ?view=weight ouvre directement le nouvel onglet. Affichage des repères sur l’accueil facultatif. Aucun objectif de vitesse, aucune projection ni XP lié au poids.
- Mise à jour du cache PWA et version des ressources statiques. Après déploiement, vérifier que V2.6 s’affiche dans la barre latérale PC et recharger la page si nécessaire.
