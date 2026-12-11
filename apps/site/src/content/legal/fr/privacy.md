---
title: Vie privée
description: Ce que spaka.app, l'app Spaka et l'hébergement de Spaka apprennent de vous, et ce qu'ils n'envoient jamais.
updated: 2026-12-08
---

Spaka est une app qui tourne sur votre ordinateur. Cette page dit ce que ce site, l'app et l'hébergement de Spaka apprennent de vous. En bref: vos sites restent sur votre ordinateur tant que vous ne les publiez pas, vos conversations ne vont qu'à l'IA que vous avez connectée, et les statistiques sont anonymes et se désactivent.

## Ce site

- **Les visites sont comptées par Cloudflare Web Analytics.** Il ne dépose aucun cookie et ne vous donne aucun identifiant: il compte les pages vues, le site d'où vous venez, votre pays, votre navigateur et votre système, et la vitesse de chargement des pages. C'est pourquoi il n'y a pas de bandeau de consentement.
- **Le site ne dépose aucun cookie.** Il retient, dans votre navigateur seulement, que vous avez fermé le bandeau qui propose l'autre langue. Cela ne quitte jamais votre navigateur.
- **Il n'y a aucun formulaire** ni lettre d'information: le site ne recueille aucune adresse e-mail.
- **Les téléchargements viennent de GitHub.** Les boutons Télécharger mènent aux fichiers des versions de Spaka sur GitHub, qui les compte; la politique de confidentialité de GitHub s'y applique.
- Comme tout hébergeur, **Cloudflare** traite les données techniques de chaque requête, dont votre adresse IP, pour vous envoyer la page et protéger le site des attaques.

## L'app

### Vos sites

Chaque site est un dossier de fichiers sur votre ordinateur. L'app n'en envoie rien nulle part tant que vous ne le publiez pas, et alors seulement à l'endroit que vous avez choisi.

### Votre IA

Ce que vous écrivez à l'agent, les fichiers qu'il lit pour vous répondre et ses recherches sur le web vont au fournisseur d'IA que vous avez connecté: Anthropic pour Claude, OpenAI pour ChatGPT et ses modèles, Google pour Gemini, Vertex AI et Google AI, Mistral AI pour ses modèles. Par OpenRouter, ils vont à OpenRouter, qui les transmet à un fournisseur qui fait tourner le modèle que vous avez choisi. Ils passent par votre propre compte chez ce fournisseur, dont les conditions et la politique de confidentialité s'appliquent. Spaka n'a aucun serveur entre vous et votre IA.

Vos clés et vos connexions restent sur votre ordinateur, chiffrées par votre système: le trousseau sur macOS, votre compte Windows sur Windows.

Google AI passe par Antigravity, le programme de Google, qui tourne sur votre ordinateur et échange avec Google sous votre compte. Sa connexion est conservée par Antigravity dans un fichier à lui, parmi les données de Spaka sur votre ordinateur, pas dans le trousseau de votre système, et les autres agents de Spaka ne peuvent pas le lire. Se déconnecter de Google AI dans Spaka l'efface.

### Statistiques anonymes

Pour savoir quelles parties de Spaka servent, l'app envoie des statistiques anonymes à [Aptabase](https://aptabase.com), un service de statistiques open source hébergé dans l'Union européenne. Elles sont actives tant que vous ne les désactivez pas dans **Réglages › Confidentialité**.

Chacune porte la version de l'app, le nom et la version du système, et c'est l'un de ces événements:

- Spaka lancé, une fois par jour;
- la création d'un site ou d'une app, et le template de Spaka de départ;
- un message envoyé, et le type de compte de son agent (Claude, ChatGPT, Gemini…);
- une modification dans la page, un bloc ajouté, le thème changé, le contenu changé;
- la publication d'un site ou d'une app, et comment;
- la visite guidée terminée ou passée;
- une mise à jour installée;
- une erreur, et son type.

Jamais un message, le contenu d'un site ou d'une app, un nom de fichier ou une adresse. Elles ne portent aucun identifiant: les événements d'une même utilisation de l'app sont regroupés sous un nombre tiré au hasard, gardé en mémoire seulement et oublié quand vous quittez l'app.

### Templates et mises à jour

L'app télécharge les templates depuis `templates.spaka.app`, ses propres mises à jour depuis GitHub et, la première fois que vous vous connectez avec Google AI, Antigravity depuis la page de Google sur GitHub. Ces requêtes ne portent rien de vous au-delà de ce que porte tout téléchargement.

## L'hébergement de Spaka

Quand vous publiez un site à votre propre adresse sur spaka.page, l'hébergement de Spaka garde:

- **votre adresse e-mail**, pour vous connecter par un lien envoyé depuis `hello@mail.spaka.app`;
- **les fichiers de vos sites**, pour les servir;
- **ce que vos visiteurs envoient par les formulaires de vos sites**, gardé pour vous dans la base de données de votre site, que vous seul lisez, depuis l'app.

L'hébergement de Spaka tourne sur Cloudflare.

## Vos droits

Vous pouvez demander ce que Spaka garde de vous, le faire corriger, ou faire supprimer votre compte et ses sites, en écrivant à [hello@spaka.app](mailto:hello@spaka.app). Qui édite Spaka est dit dans les [mentions légales](/fr/legal/). Vous pouvez aussi saisir l'autorité de protection des données de votre pays (en France, la CNIL).
