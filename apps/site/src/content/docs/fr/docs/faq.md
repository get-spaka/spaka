---
title: Questions fréquentes
description: Des réponses courtes aux questions fréquentes sur le coût de Spaka, les comptes d'IA, les fichiers et les limites.
sidebar:
  order: 10
---

## Spaka est-il gratuit ?

Oui. Spaka est gratuit et open source, sous licence MIT, et vous n'avez besoin d'aucun compte Spaka pour créer des sites. L'agent fonctionne avec votre propre compte d'IA : ce sont donc les limites de votre abonnement ou la facturation de votre fournisseur qui s'appliquent. Un compte Spaka n'est nécessaire que pour publier sur l'hébergement de Spaka, à `<name>.spaka.app`.

## Quelle IA puis-je utiliser ?

Claude, avec un abonnement Claude, un compte Claude Console ou une clé d'API ; ChatGPT, avec un abonnement Plus ou Pro ; une clé d'API d'OpenAI ou de Google AI Studio (Gemini) ; ou Vertex AI, avec une clé ou votre connexion gcloud. Vous pouvez en connecter plusieurs et choisir un modèle d'IA par site. Voir [Connecter votre IA](/fr/docs/connect-your-ai/).

## Où sont conservés mes sites ?

Sur votre ordinateur, dans **Documents › Spaka** : chaque site est un dossier de fichiers ordinaires. **Open a folder…**, en haut de la barre latérale, ouvre un site conservé n'importe où ailleurs. Rien n'est en ligne tant que vous ne le [publiez](/fr/docs/publish/) pas.

## Spaka fonctionne-t-il sur Linux, ou sur un Mac Intel ?

Pas encore. Spaka fonctionne sur les Mac avec Apple silicon (macOS 13 ou plus récent), et sur Windows x64 en bêta. Voir [Installer Spaka](/fr/docs/install/).

## Puis-je utiliser Spaka hors ligne ?

Pas pour créer un site. L'agent passe par votre compte d'IA, et les templates sont téléchargés quand vous en affichez ou en choisissez un.

## Dans quelle langue mon site sera-t-il écrit ?

Dans la langue de votre message, sauf si vous en demandez une autre. L'interface de Spaka elle-même est en anglais.

## Puis-je annuler un changement ?

Oui. Chaque tour de l'agent et chaque changement que vous faites à la main est enregistré comme une version. Annulez le dernier changement depuis la barre de l'aperçu, ou revenez à n'importe quelle version antérieure dans l'historique. Voir [Modifier à la main et commenter](/fr/docs/edit-by-hand/#annuler-et-historique).

## Puis-je passer à un autre template plus tard ?

Non : un site garde le template dont il est parti. Changez son allure avec le [thème](/fr/docs/theme/), ajoutez des sections depuis l'onglet **Blocks**, ou demandez à l'agent.

## Puis-je changer de modèle d'IA en cours de création d'un site ?

Oui, avec le sélecteur de modèle de la zone de message. Passer de Claude à un autre fournisseur, ou l'inverse, donne au nouvel agent un résumé de la conversation ; le site lui-même est dans ses fichiers.

## Puis-je utiliser mon propre nom de domaine ?

Sur GitHub Pages, Cloudflare ou votre propre serveur, oui : la fenêtre Publish explique comment. L'hébergement de Spaka donne une adresse `<name>.spaka.app` ; y connecter votre propre nom de domaine n'est pas encore possible. Spaka ne vend pas de noms de domaine pour l'instant.

## Les visiteurs peuvent-ils m'envoyer des messages par mon site ?

Oui. Demandez un formulaire à l'agent. Ce qu'envoient les visiteurs est conservé par le site publié et listé dans l'onglet **Content**, sur l'hébergement de Spaka, sur Cloudflare ou sur un serveur. Sur GitHub Pages ou avec un simple dossier de fichiers, c'est un service de formulaires qui vous l'envoie par e-mail. Voir [Contenus et formulaires](/fr/docs/content-and-forms/).

## Spaka utilise-t-il ma propre configuration de Claude ?

Non. L'agent de Spaka garde sa propre connexion, ses propres réglages et ses propres conversations, indépendamment de tout Claude que vous utilisez ailleurs. Vous pouvez lui donner des compétences et des connecteurs dans les paramètres de Spaka, pour tous vos sites ou pour un seul.

## Est-il sûr de laisser l'agent exécuter des commandes ?

Sur Mac, l'agent travaille dans le bac à sable du système : il n'écrit que dans le dossier du site et dans le dossier temporaire, et ne peut pas lire votre dossier personnel. Sur Windows, le shell de l'agent est PowerShell, dans un bac à sable propre à Spaka : il n'écrit que dans le dossier de vos sites et dans un dossier temporaire, et ne peut pas lire le reste de votre dossier personnel, mais l'agent d'un site peut atteindre vos autres sites. Voir [Windows et sécurité](/fr/docs/windows-and-security/).

## Où trouver de l'aide dans l'app ?

Demandez à l'agent : il répond aussi aux questions sur Spaka. Sur Mac, le menu **Help** propose **Tour of Spaka**, **Ask the Agent** et **Keyboard Shortcuts**. Chaque bouton affiche une info-bulle qui dit ce qu'il fait.
