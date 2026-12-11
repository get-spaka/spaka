---
title: Questions fréquentes
description: Des réponses courtes aux questions fréquentes sur le coût de Spaka, les comptes d'IA, les fichiers et les limites.
sidebar:
  order: 11
---

## Spaka est-il gratuit ?

Oui. Spaka est gratuit et open source, sous licence MIT, et vous n'avez besoin d'aucun compte Spaka pour créer des sites ou des apps. L'agent fonctionne avec votre propre compte d'IA: ce sont donc les limites de votre abonnement ou la facturation de votre fournisseur qui s'appliquent. Un compte Spaka n'est nécessaire que pour publier sur l'hébergement de Spaka, à `<name>.spaka.page`.

## Quelle IA puis-je utiliser ?

Claude, avec un abonnement Claude, un compte Claude Console ou une clé d'API; ChatGPT, avec un abonnement Plus ou Pro; Google AI, avec un abonnement Google AI Pro ou Ultra; une clé d'API d'OpenAI ou de Google AI Studio (Gemini); Vertex AI, avec une clé ou votre connexion gcloud; ou une clé d'API d'OpenRouter ou de Mistral AI. Vous pouvez en connecter plusieurs et choisir un modèle d'IA par site ou par app. Voir [Connecter votre IA](/fr/docs/connect-your-ai/).

## Où sont conservés mes sites et mes apps ?

Sur votre ordinateur, dans **Documents › Spaka**: chaque site ou app est un dossier de fichiers ordinaires. **Open a folder…**, en haut de la barre latérale, ouvre un dossier conservé n'importe où ailleurs. Rien n'est en ligne tant que vous ne [publiez](/fr/docs/publish/) pas.

## Un développeur peut-il travailler aussi sur mon site ou mon app ?

Oui, par un dépôt git. Connectez-en un dans le groupe **Git sync** des réglages de votre site: chaque changement que vous faites devient un commit, et ce qu'un développeur pousse revient dans Spaka. Voir [Garder votre site ou votre app dans un dépôt git](/fr/docs/git-sync/).

## Spaka fonctionne-t-il sur Linux, ou sur un Mac Intel ?

Pas encore. Spaka fonctionne sur les Mac avec Apple silicon (macOS 13 ou plus récent), et sur Windows x64 en bêta. Voir [Installer Spaka](/fr/docs/install/).

## Puis-je utiliser Spaka hors ligne ?

Pas pour créer un site ou une app. L'agent passe par votre compte d'IA, et les templates sont téléchargés quand vous en affichez ou en choisissez un.

## Dans quelle langue l'agent écrira-t-il mon site ou mon app ?

Dans la langue de votre message, sauf si vous en demandez une autre. L'interface de Spaka elle-même est en anglais.

## Puis-je annuler un changement ?

Oui. Chaque tour de l'agent et chaque changement que vous faites à la main est enregistré comme une version. Annulez le dernier changement depuis la barre de l'aperçu, ou revenez à n'importe quelle version antérieure dans l'historique. Voir [Modifier à la main et commenter](/fr/docs/edit-by-hand/#annuler-et-historique).

## Puis-je passer à un autre template plus tard ?

Non: un site ou une app garde son template de départ. Changez son allure avec le [thème](/fr/docs/theme/), ajoutez des sections depuis l'onglet **Blocks**, ou demandez à l'agent.

## Puis-je changer de modèle d'IA en cours de création d'un site ou d'une app ?

Oui, avec le sélecteur de modèle de la zone de message. Passer de Claude à un autre fournisseur, ou l'inverse, donne au nouvel agent un résumé de la conversation; le site ou l'app, de son côté, est dans ses fichiers.

## Puis-je utiliser mon propre nom de domaine ?

Sur GitHub Pages, Cloudflare ou votre propre serveur, oui: la fenêtre Publish explique comment. L'hébergement de Spaka donne une adresse `<name>.spaka.page`; y connecter votre propre nom de domaine n'est pas encore possible. Spaka ne vend pas de noms de domaine pour l'instant.

## Les visiteurs peuvent-ils m'envoyer des messages par mon site ou mon app ?

Oui. Demandez un formulaire à l'agent. Ce qu'envoient les visiteurs est conservé par le site ou l'app en ligne et listé dans l'onglet **Content**, sur l'hébergement de Spaka, sur Cloudflare ou sur un serveur. Sur GitHub Pages ou avec un simple dossier de fichiers, c'est un service de formulaires qui vous l'envoie par e-mail. Voir [Contenus et formulaires](/fr/docs/content-and-forms/).

## Spaka utilise-t-il ma propre configuration de Claude ?

Non. L'agent de Spaka garde sa propre connexion, ses propres réglages et ses propres conversations, indépendamment de tout Claude que vous utilisez ailleurs. Vous pouvez lui donner des compétences et des connecteurs dans les paramètres de Spaka, pour tous vos sites et toutes vos apps, ou pour l'un d'eux seulement.

## Est-il sûr de laisser l'agent exécuter des commandes ?

Sur Mac, l'agent travaille dans le bac à sable du système: il n'écrit que dans le dossier du site ou de l'app et dans le dossier temporaire, et ne peut pas lire votre dossier personnel. Sur Windows, le shell de l'agent est PowerShell, dans un bac à sable propre à Spaka: il n'écrit que dans le dossier de vos sites et de vos apps et dans un dossier temporaire, et ne peut pas lire le reste de votre dossier personnel, mais l'agent d'un site ou d'une app peut atteindre les autres. Voir [Windows et sécurité](/fr/docs/windows-and-security/).

## Où trouver de l'aide dans l'app ?

Demandez à l'agent: il répond aussi aux questions sur Spaka. Sur Mac, le menu **Help** propose **Tour of Spaka**, **Ask the Agent** et **Keyboard Shortcuts**. Chaque bouton affiche une info-bulle qui dit ce qu'il fait.
