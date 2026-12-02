---
title: Pourquoi Spaka
description: Spaka est une app de bureau gratuite et open source qui crée des sites web avec un agent d'IA, sur votre propre ordinateur, avec l'IA que vous utilisez déjà. Voici pourquoi je l'ai faite ainsi, et ce qu'elle n'est pas.
date: 2026-12-02
author: Matt
---

Spaka est une app de bureau qui crée des sites web avec un agent d'IA. Vous décrivez le site, ou vous choisissez l'un des 38 templates, et l'agent l'écrit pendant que vous regardez la page prendre forme. Ensuite, vous le modifiez, en parlant à l'agent ou à la main, directement dans la page, et vous le publiez.

Le premier écran de ce site le dit en trois phrases courtes : votre ordinateur, votre IA préférée, gratuit et open source. Je ne les ai pas choisies parce qu'elles sonnent bien. Chacune est une décision que j'ai prise tôt, et chacune a fermé des portes. Ce billet explique pourquoi.

## Pourquoi une app de bureau

Les outils de création de sites qui intègrent une IA tournent en général dans un navigateur et gardent votre site sur leurs serveurs. J'ai pris le chemin inverse, pour trois raisons.

La première, c'est l'IA que vous payez déjà. Si vous avez un abonnement Claude ou ChatGPT, un outil qui fait tourner le modèle d'IA sur ses propres serveurs vous fait payer ce travail une deuxième fois, à travers sa propre formule. Une app de bureau peut faire tourner l'agent sur l'abonnement ou la clé d'API que vous avez déjà. Des trois raisons, c'est celle qui a pesé le plus, et c'est écrit ainsi dans la fiche de décision.

La deuxième, ce sont les outils de l'agent. Un bon agent de code a besoin d'un shell : pour convertir des images, lancer un script sur cinquante fichiers, récupérer une bibliothèque. Sur un serveur, cela veut dire un bac à sable pour chaque personne qui utilise le service. Sur votre Mac, le système d'exploitation en a déjà un. L'agent de Spaka lance ses commandes dans le bac à sable de macOS : il n'écrit que dans le dossier du site et dans le dossier temporaire du système, et il ne peut pas lire le reste de votre dossier personnel.

La troisième, c'est la propriété. Dans Spaka, un site est un dossier de fichiers ordinaires, créé dans Documents/Spaka : des templates Liquid pour les pages, des enregistrements en Markdown et en YAML, un fichier de thème, des classes Tailwind et daisyUI, htmx 4 pour ce qui se met à jour sur place. Il n'y a ni base de données qui appartiendrait à l'app, ni arbre de composants en JSON. Les agents de code savent bien modifier des fichiers, et vous pouvez ouvrir ce dossier dans n'importe quel éditeur, le copier ou le versionner. Il est à vous, sous une forme qui ne dépend pas de Spaka.

## Votre ordinateur

Votre ordinateur ne se contente pas de stocker les fichiers. L'aperçu est une vraie vue de navigateur, le Chromium d'Electron, le même sur tous les systèmes, alimentée par un petit serveur qui n'écoute que sur votre machine. Quand l'agent écrit un fichier, Spaka n'attend pas qu'il arrive sur le disque : il en lit le contenu à mesure que le modèle d'IA l'envoie, referme ce qui est encore ouvert, en fait le rendu et met à jour l'aperçu, au plus une fois toutes les 60 ms. Dans les premières mesures, avec Sonnet 5.5, la page changeait pour la première fois au bout de 1,9 seconde en médiane, et la page d'accueil était complète au bout de 21,4 secondes en médiane, sans jamais rester figée plus de deux secondes environ. Regarder une page apparaître section par section, c'est le moment autour duquel Spaka est construit.

Après chaque tour de l'agent et chaque modification que vous faites à la main, Spaka prend un instantané, et vous pouvez revenir à n'importe lequel. Quand un site a besoin d'un secret, comme la clé d'un service de paiement, l'app le garde, chiffré par le trousseau de votre système, et ne l'écrit jamais dans les fichiers du site. L'agent connaît le nom du secret, jamais sa valeur.

À part ce que l'agent envoie à votre fournisseur d'IA pour faire son travail, rien de votre site ne quitte votre ordinateur avant que vous le publiiez.

## Votre IA préférée

Spaka fonctionne avec Claude, par un abonnement Claude ou une clé d'API, et avec ChatGPT (Plus ou Pro, par Sign in with ChatGPT), une clé d'API OpenAI, une clé d'API Gemini ou Vertex AI. Claude tourne avec le Claude Agent SDK d'Anthropic et le binaire officiel, non modifié. Les autres tournent dans un harness propre à Spaka, construit sur les bibliothèques open source de Pi. Vous pouvez connecter plusieurs comptes et changer de modèle d'IA au milieu d'un site : son état est dans ses fichiers, et le modèle d'IA suivant reprend à partir d'eux.

Je ne voulais pas choisir le gagnant à votre place. Les modèles d'IA se succèdent à quelques mois d'intervalle, et celui qui convient à votre budget n'est peut-être pas celui qui convient au mien. Avant de choisir comment piloter chaque fournisseur, j'ai mesuré comment les candidats construisent une page dans Spaka ; les chiffres sont dans le troisième billet.

Spaka ne vend pas d'IA. Ce que fait l'agent est imputé à votre abonnement ou à votre clé, et la conversation va au fournisseur que vous avez choisi, sous votre propre compte.

## Gratuit et open source

L'app est gratuite et sous licence MIT. Aucun compte n'est nécessaire pour l'utiliser.

Le travail aussi est ouvert. À côté du code, le dépôt garde les raisons qui l'expliquent. Les décisions produit sont numérotées dans une liste tenue au fil de l'eau (les numéros dépassent six cents), celles qui sont difficiles à défaire ont chacune leur fiche de décision d'architecture, et les essais que j'ai menés avant de choisir (les harness d'agent, le socle de l'app de bureau, l'aperçu en direct) sont conservés sous forme de rapports, avec leurs mesures. Si vous voulez savoir pourquoi quelque chose fonctionne comme ça, la réponse est en général écrite quelque part.

Il y a plusieurs façons de publier. La plus simple tient en un bouton, qui met votre site à l'adresse `<name>.spaka.app`, sur l'hébergement de Spaka, avec un compte Spaka auquel vous vous connectez par un lien envoyé par e-mail, sans mot de passe. Les autres sont GitHub Pages, votre propre compte Cloudflare, un serveur à vous, ou un dossier sur votre ordinateur que vous mettez en ligne vous-même. L'export vers un dossier reste possible pour chaque site, en site statique, en app Node ou en Cloudflare Worker. L'hébergement de Spaka est la seule partie dont le code n'est pas public : il vit dans un dépôt privé, parce que c'est là que se trouvent les règles contre les abus et les quotas.

## Ce qu'est Spaka

- Une app de bureau pour macOS sur Apple silicon (macOS 13 ou plus récent), avec une bêta pour Windows x64.
- Faite pour des gens que j'appellerais semi-techniques : à l'aise avec un ordinateur, pas forcément avec le code.
- Adaptée à un site statique comme à un petit site dynamique : des formulaires dont les réponses restent dans le site, des collections d'enregistrements avec une page pour chacun, du code qui tourne sur le serveur du site.
- Une conversation avec un agent qui peut vous poser des questions, vous remettre un plan avant d'écrire quoi que ce soit quand vous le lui demandez, et regarder les pages qu'il construit sur un écran d'ordinateur, de tablette ou de téléphone.
- Un éditeur dans la page elle-même : textes, liens, images, sections, commentaires que vous épinglez sur des éléments pour l'agent, un thème avec des alertes de contraste.
- 38 templates, adaptés à votre activité page par page, et une galerie de presque deux cents sections toutes prêtes.

## Ce que Spaka n'est pas

- Ce n'est pas un outil de création de sites dans le cloud. Le site sur lequel vous travaillez vit dans un dossier sur votre disque, pas dans ma base de données ; la publication le met en ligne là où vous le choisissez.
- Ce n'est pas un outil d'équipe. Il n'y a pas de fonctions de collaboration, et l'app n'a pas de système de plugins. C'est l'agent qu'on étend, avec des skills et des connecteurs, pour tous vos sites ou pour un seul.
- Spaka n'existe pas encore sur Linux. Sur Windows, c'est une bêta, et les commandes de l'agent n'y sont pas confinées par un bac à sable ; les notes de version le disent clairement.
- Son interface n'est pas encore traduite. Elle est en anglais, et le français vient ensuite. Les sites eux-mêmes sont écrits dans la langue dans laquelle vous écrivez à l'agent.
- Spaka ne vend pas de noms de domaine. Si vous voulez le vôtre, vous l'achetez chez un registrar.
- Spaka ne fait pas passer un site d'un template à un autre. Un template est le point de départ d'un site ; ensuite, ce sont le thème, les blocs et l'agent qui changent son allure.

## Où en est Spaka

La première version publique est la 0.2.0. Les parties dont je suis le plus sûr sont celles que j'ai mesurées : l'aperçu en direct, le bac à sable sur macOS, la façon dont chaque fournisseur est piloté. Celles dont je suis le moins sûr sont sur Windows, qui n'est pas en bêta pour rien.

Les deux autres billets de lancement vont plus loin : « Comment nous avons fait 38 templates » sur les templates, et « Un agent sur votre ordinateur, avec votre IA » sur l'agent, la façon dont il est confiné, et ce qui reste sur votre ordinateur jusqu'à ce que vous publiiez.
