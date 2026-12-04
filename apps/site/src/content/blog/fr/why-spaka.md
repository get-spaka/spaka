---
title: Pourquoi Spaka
description: Faire un site ou une app avec l'IA, c'est encore passer d'un outil à l'autre, de l'outil de création à l'hébergeur. Spaka vous mène de votre première phrase à votre site ou votre app en ligne, sur votre ordinateur et avec l'IA que vous utilisez déjà.
date: 2026-12-02
author: Matt
---

Faire un site ou une app avec l'IA, c'est encore passer d'un outil à l'autre. Un outil de création dans le navigateur garde votre travail sur ses serveurs et vous fait payer l'IA en plus de l'abonnement que vous avez peut-être déjà. Un agent de code écrit les fichiers et vous laisse le reste : les faire tourner, les héberger, leur donner une adresse. Pour quelqu'un d'à l'aise avec un ordinateur mais pas avec le code, chacun de ces passages de relais est l'endroit où tout s'arrête.

Spaka est une app de bureau qui vous accompagne de bout en bout, de votre première phrase à votre site ou votre app en ligne. Le premier écran de ce site la résume en trois phrases écrites par Matt : « Votre ordinateur. Votre IA préférée. Gratuit et open source. »

## D'une phrase à une page

Vous décrivez le site ou l'app, ou vous choisissez l'un des 38 templates, et l'agent l'écrit pendant que vous regardez la page prendre forme, section par section. Ce peut être un site d'une seule page ou une petite app web, avec des formulaires, des listes d'enregistrements et du code sur son serveur, comme les réservations d'une école de surf. Ensuite, vous changez ce que vous voulez en le demandant à l'agent, ou à la main, directement dans la page : les textes, les images, les sections, le thème. Chaque modification, de l'agent comme de vous, peut être annulée.

L'agent fonctionne avec l'IA que vous avez déjà : un abonnement Claude ou une clé d'API, une formule ChatGPT Plus ou Pro, ou une clé OpenAI, Gemini ou Vertex AI. Spaka ne vend pas d'IA : vous ne la payez donc pas deux fois. C'est cette raison, plus que toute autre, qui a fait de Spaka une app de bureau.

## La dernière étape était la plus dure

C'est la publication qui nous restait le plus à régler. Dans nos premières versions, il fallait enregistrer votre travail dans un dossier, puis faire glisser ce dossier sur la page d'un hébergeur. Cela marchait, et c'était exactement le genre de passage de relais que nous voulions supprimer.

Spaka héberge donc désormais lui-même les sites et les apps. Un bouton met votre site ou votre app en ligne à l'adresse `<name>.spaka.page` ; la première fois, vous vous connectez à un compte Spaka par un lien envoyé par e-mail, sans mot de passe. GitHub Pages fonctionne aussi en un bouton, une fois votre compte GitHub connecté. Votre propre compte Cloudflare, un serveur ou un dossier pour n'importe quel hébergeur restent possibles, avec les étapes affichées dans l'app.

## Tout reste à vous

Tant que vous ne publiez pas, tout se passe sur votre ordinateur. Votre site ou votre app est un dossier de fichiers ordinaires dans Documents/Spaka, que vous pouvez ouvrir dans n'importe quel éditeur, copier ou sauvegarder, et qui n'a pas besoin de Spaka pour rester à vous. Les commandes de l'agent tournent dans un bac à sable : elles peuvent en modifier les fichiers, pas lire le reste de votre dossier personnel.

L'app est gratuite et sous licence MIT, et aucun compte n'est nécessaire pour créer avec elle. Son code est [sur GitHub](https://github.com/get-spaka/spaka).

## Ce qu'elle ne fait pas encore

- Tourner sous Linux. Spaka est faite pour les Mac avec Apple silicon (macOS 13 ou plus récent), et pour Windows x64 en bêta.
- Vendre des noms de domaine. Vous en achetez un chez un registrar et vous le reliez à GitHub Pages, à Cloudflare ou à votre serveur ; un site ou une app sur spaka.page garde son adresse spaka.page pour l'instant.

## Où en est Spaka

La première version publique est la 0.2.0, à [télécharger](/fr/download/) gratuitement. Sous Windows, c'est une bêta : l'app n'y est pas encore signée, donc SmartScreen avertit d'un éditeur inconnu au premier lancement, et l'agent d'un site ou d'une app peut atteindre tous les autres, alors que sur Mac il reste dans le sien.

Deux autres billets vont plus loin : [Comment nous avons fait 38 templates](/fr/blog/38-templates/), sur les sites qui se ressemblent tous, et [Un agent sur votre ordinateur, avec votre IA](/fr/blog/your-computer-your-ai/), sur un agent qui lance des commandes sans vous demander la permission.
