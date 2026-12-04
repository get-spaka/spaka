---
title: Garder votre site ou votre app dans un dépôt git
description: "Connectez votre site ou votre app à un dépôt git à vous : chaque changement fait dans Spaka y devient un commit, et ce qu'un développeur y pousse revient dans Spaka."
sidebar:
  order: 9
---

La Git sync garde votre site ou votre app au même point qu'un dépôt git, dans les deux sens. Chaque changement fait dans Spaka y devient un commit, et ce qu'un développeur pousse dans le dépôt revient dans Spaka. Elle marche avec n'importe quel hébergeur : GitHub, GitLab, Bitbucket, Gitea ou un serveur à vous.

## Connecter un dépôt

Créez d'abord le dépôt chez votre hébergeur, et laissez-le vide : pas de README, pas de licence. Spaka n'écrase rien.

1. Cliquez sur le bouton des réglages, à côté du nom de votre site ou de votre app, au-dessus de la conversation (son infobulle dit **Settings of** suivi du nom).
2. Dans le groupe **Git sync**, collez l'adresse du dépôt, `git@github.com:vous/depot.git` ou `https://…`.
3. Cliquez sur **Connect**. Spaka vérifie le dépôt sans rien y changer, et coche ce qu'il a trouvé : « The repository is empty. » et « Your git (2.47.1) reaches it with your own keys. »
4. Vérifiez la branche, **Branch**, `main` si vous ne la changez pas, et l'auteur des commits : « Commits are by Spaka, with you as co-author », avec votre nom et votre e-mail tels que votre git les connaît.
5. Cliquez sur **Connect and send this website or app**.

Votre site ou votre app devient le premier commit du dépôt, « Start syncing with Spaka ». Le groupe montre ensuite l'adresse, la branche et **In step**.

Spaka n'envoie jamais les paquets installés, vos secrets, ce que les visiteurs ont envoyé par vos formulaires, ni les enregistrements de test.

### Sans git sur votre ordinateur

Quand votre ordinateur n'a pas git, Spaka se sert du sien, qui n'atteint que les adresses en `https://`. Le groupe demande alors davantage :

- Pour un dépôt sur github.com, si vous publiez sur [GitHub Pages](/fr/docs/publish/#github-pages), le bouton **Use my GitHub connection**, suivi du nom de votre compte, se connecte avec ce compte. Spaka n'atteint que les dépôts que vous donnez à l'app Spaka Publish dans ses réglages sur GitHub.
- Ailleurs, ou si vous préférez, un jeton d'accès, **Access token**, qui peut écrire dans le dépôt. Il est gardé chiffré sur votre ordinateur.
- Votre nom et votre e-mail, **Name** et **E-mail**, comme co-auteur des commits.

## Suivre la synchro

Une fois le dépôt connecté, un bouton à gauche de **Publish**, dans la barre de l'aperçu, montre la branche et un point :

- vert : **In step** ;
- **Syncing…** pendant que Spaka envoie ou vérifie ;
- **2 waiting** quand le dépôt est injoignable. Les commits attendent sur votre ordinateur et partent dès qu'il répond de nouveau ;
- orange, après un conflit (voir plus bas) ;
- rouge, **Stopped**.

Un clic dessus montre l'état, la dernière synchro, l'adresse et la branche du dépôt, et ses trois derniers commits avec leurs auteurs. **Sync** vérifie le dépôt tout de suite, et **Settings…** ouvre le groupe **Git sync**.

## Ce qui devient un commit

Chaque version de votre site ou de votre app, celles de son historique, devient un commit, envoyé aussitôt. Spaka en est l'auteur, et vous le co-auteur.

- **Un tour de l'agent** : l'agent donne au commit un titre court en anglais, comme « Add a pricing page with three plans », et votre message vient en dessous.
- **Vos changements à la main** : « Edited by hand in Spaka ».
- **Un retour à une version** : « Restored », avec le nom de la version. Spaka ne réécrit jamais l'historique du dépôt : revenir en arrière fait un commit de plus.
- **Des fichiers changés hors de Spaka**, dans un autre éditeur : « Changes made outside Spaka », la prochaine fois que Spaka regarde.

Les fichiers du dépôt que Spaka n'envoie pas, comme le dossier `.github` d'un développeur, restent tels quels dans le dépôt.

## Quand un développeur pousse

Spaka vérifie le dépôt à l'ouverture de votre site ou de votre app, toutes les 5 minutes tant qu'il est ouvert, et quand vous cliquez sur **Sync**. Ce qu'un développeur a poussé arrive entre deux tours de l'agent, jamais pendant. C'est une version à part entière dans l'historique, « From the repository: » suivi du titre du commit, et l'agent apprend quels fichiers ont changé avant votre prochain message.

Quand vous avez changé des lignes différentes, Spaka fusionne les deux et envoie le résultat.

### Un conflit

Quand vous avez changé les mêmes lignes, Spaka ne vous fait pas choisir ligne par ligne. Il envoie votre version sur une branche à lui, `spaka-sync`, et votre site ou votre app prend la version du dépôt. Une notice au-dessus de l'aperçu le dit : « Your website or app and the repository both changed the same lines. Your changes went to the branch spaka-sync, and here is the repository's version. »

- **Get mine back** remet votre version et l'envoie au dépôt dans un nouveau commit.
- **Copy branch name** copie `spaka-sync`, pour le développeur qui la fusionnera.
- **Dismiss** range la notice. Votre version reste dans l'historique de toute façon.

Si `spaka-sync` contient déjà le travail de quelqu'un d'autre, Spaka prend `spaka-sync-` suivi de la date. Un dépôt qui refuse les commits de Spaka, une branche protégée par exemple, est traité de la même façon : vos changements partent sur `spaka-sync`, et la notice reprend les mots du dépôt.

## Changer de branche

1. Dans le groupe **Git sync**, cliquez sur la branche.
2. Choisissez une autre branche du dépôt, ou **New branch from this version…**, puis tapez son nom et cliquez sur **Create**.

Spaka envoie d'abord ce qui attend. Votre site ou votre app montre ensuite la version de la branche, et celle que vous quittez reste dans l'historique. Une nouvelle branche part de votre site ou de votre app tel qu'il est. Vous ne pouvez pas changer de branche pendant que l'agent travaille.

## Ouvrir un site ou une app depuis son dépôt

Sur un autre ordinateur, ou après qu'un développeur l'a préparé, vous pouvez ouvrir un site ou une app directement depuis son dépôt.

1. Dans la barre latérale, cliquez sur **Open from a git repository…**, sous **Open a folder…**.
2. Collez l'adresse du dépôt. Sans git sur votre ordinateur, Spaka se connecte à github.com avec votre connexion GitHub, ou demande un jeton d'accès, puis votre nom et votre e-mail, comme plus haut.
3. Cliquez sur **Open**.

Le site ou l'app arrive dans **Documents › Spaka**, sous son nom, et s'ouvre avec sa Git sync déjà connectée. C'est le même site ou la même app que sur le premier ordinateur : les deux restent au même point grâce au dépôt. Son historique commence sur cet ordinateur ; chaque ordinateur garde le sien.

Spaka refuse un dépôt qui ne contient pas de site ou d'app Spaka, et un site ou une app déjà présent sur cet ordinateur : « This website or app is already on this computer, in Documents › Spaka › Bakery. »

## Déconnecter

Dans le groupe **Git sync**, cliquez sur **···**, puis sur **Disconnect…**, et confirmez. Le dépôt et votre site ou votre app restent tels quels ; Spaka oublie la connexion sur cet ordinateur. Vous pourrez reconnecter le même dépôt plus tard : Spaka y retrouvera votre site ou votre app.

## Bon à savoir

- Le dépôt doit être vide, ou contenir déjà ce même site ou cette même app. Spaka refuse un dépôt qui contient autre chose : « This repository isn't empty. »
- Une seule branche est synchronisée à la fois.
- Une adresse en `ssh://` ou `git@` demande git sur votre ordinateur.
- Sur GitHub, un fichier de plus de 100 Mo arrête la synchro, et la notice le nomme. Réduisez-le ou retirez-le, puis cliquez sur **Sync**. Les autres hébergeurs donnent leur propre limite quand ils refusent un fichier.
