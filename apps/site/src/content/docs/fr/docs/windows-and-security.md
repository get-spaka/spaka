---
title: Windows et sécurité
description: Comprenez ce que l'agent de Spaka peut atteindre sur votre ordinateur, en quoi la bêta pour Windows diffère de la version Mac, et ce que Spaka garde ou envoie.
sidebar:
  order: 9
---

L'agent de Spaka travaille sur votre ordinateur : il écrit des fichiers et exécute des commandes pour construire votre site. Ce guide explique ce qui l'encadre sur Mac et sur Windows, et ce que Spaka garde ou envoie.

## Sur Mac : l'agent travaille dans un bac à sable

Sur macOS, les commandes de l'agent s'exécutent dans le bac à sable du système :

- il n'écrit que dans le dossier du site et dans le dossier temporaire du système ;
- il ne lit que ces dossiers et les fichiers système dont ses commandes ont besoin : votre dossier personnel et vos mots de passe du trousseau sont donc hors de sa portée ;
- il peut accéder à internet, pour lire le web et télécharger ce dont un site a besoin.

Comme le bac à sable le contient, l'agent ne vous demande pas la permission avant d'exécuter une commande.

## Sur Windows : une bêta sans bac à sable

Spaka pour Windows est une bêta pour les PC x64. Elle diffère de la version Mac sur trois points.

**L'installeur n'est pas encore signé.** À son premier lancement, Windows SmartScreen avertit d'un éditeur inconnu. Choisissez **Informations complémentaires**, puis **Exécuter quand même**. Spaka s'installe pour votre seul compte Windows, sans droits d'administrateur.

**Spaka a besoin de Git for Windows.** L'agent exécute ses commandes dans Git Bash, fourni avec Git for Windows. Au premier lancement, Spaka affiche **Spaka needs Git for Windows** :

1. Cliquez sur **Download Git for Windows**, et lancez son installeur. Ses choix par défaut conviennent.
2. Revenez dans Spaka et cliquez sur **Check again**.

L'agent ne démarre pas tant que Git for Windows n'est pas trouvé.

**Les commandes de l'agent ne sont pas confinées par un bac à sable.** Ce qui les surveille dépend du modèle d'IA :

- **Avec Claude**, son mode auto juge chaque commande risquée, et ce qu'il bloque est refusé.
- **Avec les autres modèles d'IA** (ChatGPT, OpenAI, Gemini, Vertex AI), une simple commande de fichier sur les fichiers du site, comme en copier, en déplacer ou en supprimer un, s'exécute aussitôt. Toute autre commande vous est d'abord montrée sur une carte **Command**, qui dit ce que l'agent veut exécuter.

Sur cette carte :

- **Run it** exécute la commande dans le dossier du site, sans bac à sable : elle peut atteindre vos autres fichiers. Ne la choisissez que si vous comprenez ce que fait la commande.
- **Don't run it** la refuse. L'agent continue sans elle.

## Vos comptes et vos clés

- Spaka ne voit jamais vos mots de passe : vous vous connectez à Claude, à ChatGPT ou à GitHub sur leurs propres pages, dans votre navigateur, et à votre compte Spaka avec un lien envoyé par e-mail.
- Les clés d'API sont conservées chiffrées sur cet ordinateur, par le système.
- L'agent garde sa propre connexion et ses propres conversations, indépendamment de tout Claude que vous utilisez ailleurs, et démarre sans aucun de vos réglages, compétences ou connecteurs Claude.

## Vos sites et leurs secrets

- Chaque site est un dossier de fichiers ordinaires sur votre ordinateur. Rien n'est mis en ligne tant que vous ne le [publiez](/fr/docs/publish/) pas.
- L'historique du site est conservé par Spaka, hors de son dossier, là où l'agent ne peut ni le lire ni le modifier.
- Certains sites ont besoin d'une clé pour un autre service, comme un service de paiement ou d'e-mail. L'agent vous la demande alors sur une carte : donnez-la à cet endroit, ou plus tard dans les paramètres du site, sous **Secrets**. Un secret est conservé chiffré sur cet ordinateur, jamais dans le dossier du site, et l'agent apprend seulement qu'il a été donné. Quand vous publiez sur Cloudflare ou sur un serveur, Spaka écrit les secrets dans le fichier `.env` du dossier exporté, pour que le site les ait une fois en ligne.

## Les paquets qu'ajoute l'agent

Un site peut utiliser du code publié par d'autres, sous forme de paquets, depuis le registre de npm. Spaka vérifie chaque paquet avant de l'installer :

- un paquet qui a une faille connue, ou qui compile du code natif à son installation, est refusé ;
- un paquet douteux, par exemple très récent, rarement téléchargé, nommé comme un paquet connu, ou sans dépôt de code source, vous est montré sur une carte **Package**, avec **Install it** ou **Don't install it** ;
- les paquets sont installés sans exécuter leurs scripts d'installation.

Les paquets d'un site sont listés dans ses paramètres, sous **Packages**, chacun avec **Remove it**.

## Connecteurs

Un connecteur donne à l'agent des outils d'un autre service ou programme (Settings › **Connectors**). Un connecteur qui lance un programme sur votre ordinateur s'exécute avec vos droits d'accès, hors du bac à sable de l'agent : n'ajoutez qu'un programme en qui vous avez confiance. Quand un site que vous ouvrez apporte un tel connecteur dans son dossier, celui-ci reste désactivé jusqu'à ce que vous cliquiez sur **Turn it on**, après avoir lu sa commande.

## Ce qu'envoie Spaka

- Les messages de l'agent vont au fournisseur d'IA du compte que vous avez connecté.
- Spaka envoie des statistiques d'utilisation anonymes à Aptabase, un service de statistiques hébergé dans l'Union européenne, sans aucun identifiant : la version de l'app, le système, et des événements comme « un site créé » ou « un bloc ajouté ». Jamais un message, le contenu d'un site, un nom de fichier ni une adresse. Désactivez-les dans Settings › **Privacy**, avec **Share anonymous usage statistics**.
