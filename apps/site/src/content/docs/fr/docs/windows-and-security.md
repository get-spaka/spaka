---
title: Windows et sécurité
description: Comprenez ce que l'agent de Spaka peut atteindre sur votre ordinateur, sur Mac et sur Windows, et ce que Spaka garde ou envoie.
sidebar:
  order: 10
---

L'agent de Spaka travaille sur votre ordinateur: il écrit des fichiers et exécute des commandes pour construire votre site ou votre app. Ce guide explique ce qui l'encadre sur Mac et sur Windows, et ce que Spaka garde ou envoie.

## Sur Mac: l'agent travaille dans un bac à sable

Sur macOS, les commandes de l'agent s'exécutent dans le bac à sable du système:

- il n'écrit que dans le dossier de votre site ou de votre app et dans le dossier temporaire du système;
- dans votre dossier personnel, il ne lit que ce dossier, et il ne lit rien sur les autres disques: vos documents et vos mots de passe du trousseau sont donc hors de sa portée; il lit les fichiers du système;
- il peut accéder à internet, pour lire le web et télécharger ce dont un site ou une app a besoin.

Comme le bac à sable le contient, l'agent ne vous demande pas la permission avant d'exécuter une commande.

## Sur Windows: un bac à sable propre à Spaka

Spaka pour Windows est une bêta pour les PC x64. Windows n'offre aucun bac à sable qu'une app comme Spaka puisse utiliser sans droits d'administrateur; Spaka apporte donc le sien: le shell de l'agent est Windows PowerShell, présent sur tous les Windows, lancé avec une version restreinte des droits de votre compte. Il n'y a rien à installer pour cela.

- Il n'écrit que dans le dossier de vos sites et de vos apps (Documents › Spaka) et dans un dossier temporaire propre à Spaka.
- Il ne lit ni ne liste le reste de votre dossier personnel.
- Il lit les fichiers du système et les programmes, ce que Windows laisse lire à tous les utilisateurs (d'autres disques, par exemple), et vos réglages Windows dans le registre, sans pouvoir les modifier.
- Il peut accéder à internet, pour récupérer une bibliothèque ou lire une page.

Comme sur Mac, l'agent ne vous demande pas la permission avant d'exécuter une commande, et une commande que le bac à sable ne peut pas lancer est refusée, jamais exécutée hors de lui.

Deux choses diffèrent du Mac:

- L'agent d'un site ou d'une app peut atteindre les autres: le bac à sable ouvre d'un coup tout le dossier de vos sites et de vos apps, là où macOS limite chaque agent à son propre dossier.
- L'installeur n'est pas encore signé. À son premier lancement, Windows SmartScreen avertit d'un éditeur inconnu. Choisissez **Informations complémentaires**, puis **Exécuter quand même**. Spaka s'installe pour votre seul compte Windows, sans droits d'administrateur.

## Vos comptes et vos clés

- Spaka ne voit jamais vos mots de passe: vous vous connectez à Claude, à ChatGPT, à Google ou à GitHub sur leurs propres pages, dans votre navigateur, et à votre compte Spaka avec un lien envoyé par e-mail.
- Les clés d'API sont conservées chiffrées sur cet ordinateur, par le système.
- La connexion de Google AI est conservée par Antigravity de Google, dans son propre dossier des données de Spaka, que les autres agents de Spaka ne peuvent pas lire.
- L'agent garde sa propre connexion et ses propres conversations, indépendamment de tout Claude que vous utilisez ailleurs, et démarre sans aucun de vos réglages, compétences ou connecteurs Claude.

## Vos sites et vos apps, et leurs secrets

- Un site ou une app est un dossier de fichiers ordinaires sur votre ordinateur. Rien n'est mis en ligne tant que vous ne [publiez](/fr/docs/publish/) pas.
- L'historique d'un site ou d'une app est conservé par Spaka, hors de son dossier, là où l'agent ne peut ni le lire ni le modifier.
- Certains sites et certaines apps ont besoin d'une clé pour un autre service, comme un service de paiement ou d'e-mail. L'agent vous la demande alors sur une carte: donnez-la à cet endroit, ou plus tard dans leurs paramètres, sous **Secrets**. Un secret est conservé chiffré sur cet ordinateur, jamais dans leur dossier, et l'agent apprend seulement qu'il a été donné. Quand vous publiez sur spaka.page, Spaka envoie les secrets à son hébergement avec les fichiers. Sur Cloudflare ou sur un serveur, il les écrit dans le fichier `.env` du dossier exporté, pour que votre site ou votre app les ait une fois en ligne.

## Les paquets qu'ajoute l'agent

Un site ou une app peut utiliser du code publié par d'autres, sous forme de paquets, depuis le registre de npm. Spaka vérifie chaque paquet avant de l'installer:

- un paquet qui a une faille connue, ou qui compile du code natif à son installation, est refusé;
- un paquet douteux, par exemple très récent, rarement téléchargé, nommé comme un paquet connu, ou sans dépôt de code source, vous est montré sur une carte **Package**, avec **Install it** ou **Don't install it**;
- les paquets sont installés sans exécuter leurs scripts d'installation.

Les paquets d'un site ou d'une app sont listés dans ses paramètres, sous **Packages**, chacun avec **Remove it**.

## Connecteurs

Un connecteur donne à l'agent des outils d'un autre service ou programme (Settings › **Connectors**). Un connecteur qui lance un programme sur votre ordinateur s'exécute avec vos droits d'accès, hors du bac à sable de l'agent: n'ajoutez qu'un programme en qui vous avez confiance. Quand un site ou une app que vous ouvrez apporte un tel connecteur dans son dossier, celui-ci reste désactivé jusqu'à ce que vous cliquiez sur **Turn it on**, après avoir lu sa commande.

## Ce qu'envoie Spaka

- Les messages de l'agent vont au fournisseur d'IA du compte que vous avez connecté.
- Une image que l'agent génère est demandée à un compte connecté qui fait des images (Gemini, Vertex AI, OpenAI ou OpenRouter), qui peut être un autre fournisseur que celui du modèle d'IA de votre site ou de votre app. Les recherches d'images vont à Openverse et à Wikimedia Commons.
- Spaka envoie des statistiques d'utilisation anonymes à Aptabase, un service de statistiques hébergé dans l'Union européenne, sans aucun identifiant: la version de Spaka, le système, et des événements comme « la création d'un site ou d'une app » ou « l'ajout d'un bloc ». Jamais un message, le contenu d'un site ou d'une app, un nom de fichier ni une adresse. Désactivez-les dans Settings › **Privacy**, avec **Share anonymous usage statistics**.
