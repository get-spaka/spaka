---
title: Pourquoi Spaka
description: Spaka est une app de bureau gratuite et open source qui crée des sites web avec un agent d'IA, sur votre ordinateur et avec l'IA que vous utilisez déjà. Pourquoi nous l'avons faite ainsi, et ce qu'elle ne fait pas encore.
date: 2026-12-02
author: Matt
---

Spaka est une app de bureau qui crée des sites web avec un agent d'IA. Vous décrivez le site, ou vous choisissez l'un des 38 templates, et l'agent l'écrit pendant que vous regardez la page prendre forme. Ensuite, vous le modifiez, en le demandant à l'agent ou à la main, directement dans la page, et vous le publiez.

Elle est faite pour les gens à l'aise avec un ordinateur, sans l'être forcément avec le code, et pour toutes sortes de sites, d'une seule page à un petit site dynamique, avec des formulaires, des listes d'enregistrements et du code sur son serveur. Le premier écran de ce site la résume en trois phrases écrites par Matt : « Votre ordinateur. Votre IA préférée. Gratuit et open source. »

## Votre ordinateur

Votre site est un dossier de fichiers ordinaires sur votre disque, dans Documents/Spaka. Vous pouvez l'ouvrir dans n'importe quel éditeur, le copier ou le sauvegarder, et il n'a pas besoin de Spaka pour rester à vous.

L'agent travaille lui aussi sur votre ordinateur. Il lance des commandes pour convertir des images ou récupérer une bibliothèque, dans un bac à sable : il peut modifier les fichiers de votre site, pas lire le reste de votre dossier personnel. Chaque modification, de l'agent comme de vous, peut être annulée, et rien ne part en ligne avant que vous publiiez.

## Votre IA préférée

Spaka ne vend pas d'IA. L'agent fonctionne avec celle que vous avez déjà : un abonnement Claude ou une clé d'API, une formule ChatGPT Plus ou Pro, ou une clé OpenAI, Gemini ou Vertex AI. Si vous payez déjà Claude ou ChatGPT, vous ne payez pas l'IA une deuxième fois dans la formule d'un outil de création de sites. C'est cette raison, plus que toute autre, qui a fait de Spaka une app de bureau.

Vous pouvez connecter plusieurs comptes et changer de modèle d'IA au milieu d'un site : le suivant reprend là où le précédent s'était arrêté.

## Gratuit et open source

L'app est gratuite et sous licence MIT, et aucun compte n'est nécessaire pour l'utiliser. Son code est [sur GitHub](https://github.com/get-spaka/spaka).

## Publier

Un bouton met votre site en ligne à l'adresse `<name>.spaka.app`, sur l'hébergement de Spaka ; la première fois, vous vous connectez à un compte Spaka par un lien envoyé par e-mail, sans mot de passe. GitHub Pages fonctionne aussi en un bouton, une fois votre compte GitHub connecté. Vous pouvez également mettre le site sur votre propre compte Cloudflare ou votre serveur, en suivant les étapes affichées dans l'app, ou l'enregistrer dans un dossier pour n'importe quel hébergeur.

## Ce qu'elle ne fait pas encore

- Tourner sous Linux. Spaka est faite pour les Mac avec Apple silicon (macOS 13 ou plus récent), et pour Windows x64 en bêta.
- Parler français. Son interface est en anglais, et le français vient ensuite. Vos sites, eux, sont écrits dans la langue dans laquelle vous écrivez à l'agent.
- Servir une équipe. Il n'y a pas de fonctions de collaboration.
- Vendre des noms de domaine. Vous en achetez un chez un registrar et vous le reliez à GitHub Pages, à Cloudflare ou à votre serveur ; un site sur spaka.app garde son adresse spaka.app pour l'instant.
- Faire passer un site à un autre template. Un template est le point de départ d'un site ; ensuite, ce sont le thème, les blocs et l'agent qui changent son allure.

## Où en est Spaka

La première version publique est la 0.2.0, à [télécharger](/fr/download/) gratuitement. Sous Windows, c'est une bêta : l'app n'y est pas encore signée, donc SmartScreen avertit d'un éditeur inconnu au premier lancement, et l'agent d'un site peut atteindre vos autres sites, alors que sur Mac il reste dans le sien.

Deux autres billets vont plus loin : [Comment nous avons fait 38 templates](/fr/blog/38-templates/), et [Un agent sur votre ordinateur, avec votre IA](/fr/blog/your-computer-your-ai/), sur l'IA que vous pouvez utiliser, ce que l'agent peut atteindre et ce qui quitte votre ordinateur.
