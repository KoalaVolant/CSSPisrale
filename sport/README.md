# Fit Quest V1

Application autonome HTML / CSS / JavaScript, en français. Aucun build, aucune dépendance externe.

## Hébergement
Décompresser l'archive et placer index.html, app.js et .nojekyll à la racine d'un dépôt GitHub (ou dans un sous-répertoire de ton site existant). Pour GitHub Pages : Settings > Pages > Deploy from a branch > main > / (root), puis Save.

## Données
Les données sont enregistrées localement dans le navigateur. La clé localStorage est fitquest-v1. Les données ne sont pas synchronisées entre appareils et ne sont pas transférées automatiquement d'un domaine à l'autre. Utiliser Réglages > Exporter JSON / Importer JSON pour une migration ou une sauvegarde. Firebase n'est pas connecté dans cette V1.

## Confidentialité
Les fichiers sources ne contiennent aucune donnée utilisateur ni aucun identifiant. Un site statique GitHub Pages n'ajoute pas d'authentification à l'application ; les entrées restent enregistrées sur le navigateur de l'utilisateur.

## Fichiers
- index.html : interface et styles responsive.
- app.js : interactions, état, statistiques et sauvegarde.
- .nojekyll : désactive le traitement Jekyll pour ces fichiers statiques.
