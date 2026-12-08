---
title: Connecter votre IA
description: Connectez votre compte Claude, ChatGPT, OpenAI, Gemini, Vertex AI, OpenRouter ou Mistral AI pour que l'agent de Spaka puisse créer vos sites et vos apps.
sidebar:
  order: 2
---

L'agent de Spaka fonctionne avec votre propre compte d'IA, celui que vous payez déjà ou la clé que vous créez. Spaka ne vous facture rien pour cela: les limites de votre abonnement s'appliquent, ou c'est votre fournisseur qui facture la clé d'API.

## Les comptes que vous pouvez connecter

- **Claude**: votre abonnement Claude, votre compte Claude Console, ou une clé d'API Claude.
- **ChatGPT**: votre abonnement ChatGPT Plus ou Pro.
- **OpenAI**: une clé d'API de la plateforme OpenAI.
- **Gemini**: une clé d'API de Google AI Studio.
- **Vertex AI**: une clé du mode express de Vertex AI, ou la connexion à Google Cloud faite sur votre ordinateur avec gcloud.
- **OpenRouter**: une clé d'API d'OpenRouter, pour les modèles GPT, Gemini, Kimi et Qwen sur un seul compte. Les modèles Claude n'y sont pas proposés: connectez un compte Claude pour eux.
- **Mistral AI**: une clé d'API de la console de Mistral AI, pour Mistral Large 4, Mistral Medium 3.5 et Devstral 2.

Vous pouvez en connecter plusieurs, et chaque site ou app garde son propre modèle d'IA.

## Connecter un compte au premier lancement

La première fois que vous ouvrez Spaka, l'écran **Welcome to Spaka** liste les comptes sous **Connect your AI**, en deux listes: **With your plan** pour Claude et ChatGPT, **With an API key** pour les autres. Cliquez sur le bouton de la ligne de celui que vous avez:

- **Claude**: **Sign in…**, puis **Sign in with your Claude plan**, **Sign in with the Claude Console** ou **Use an API key**.
- **ChatGPT**: **Sign in…**.
- **OpenAI**, **Gemini**, **OpenRouter** et **Mistral AI**: **Use a key…**, puis collez la clé. **Get a key** ouvre la page où en créer une.
- **Vertex AI**: **Connect…**, puis collez une clé du mode express, ou saisissez l'identifiant de votre projet Google Cloud (voir [les paramètres](#connecter-ou-changer-de-compte-dans-les-paramètres) pour gcloud).

Une connexion ouvre la page du fournisseur dans votre navigateur. Connectez-vous-y, puis revenez dans Spaka, qui affiche **Cancel** pendant ce temps; pour Claude, aussi **Open the sign-in page**, au cas où vous l'auriez fermée. Une clé s'enregistre avec **Save**, conservée chiffrée sur cet ordinateur.

L'écran d'accueil reste affiché jusqu'à ce qu'un compte soit connecté, puisque l'agent ne peut rien construire sans. Ensuite, il ne revient plus.

Spaka ne voit jamais votre mot de passe. Si vous utilisez déjà Claude ailleurs sur cet ordinateur, vous vous connectez quand même une fois dans Spaka: l'agent garde sa propre connexion et ses propres conversations, et démarre sans aucun de vos réglages, compétences ou connecteurs Claude.

## Connecter ou changer de compte dans les paramètres

Ouvrez les paramètres (le bouton **Settings** au pied de la barre latérale, ou ⌘, sur Mac et Ctrl+, sur Windows) et choisissez **Accounts**:

- **Claude**: **Sign in…** pour votre abonnement Claude, ou **Claude API key** avec **Use a key…**.
- **ChatGPT**: **Sign in…**, puis **Sign out** pour le déconnecter.
- **API keys**: **OpenAI API key**, **Gemini API key**, **OpenRouter API key** et **Mistral AI API key**, chacune avec **Use a key…** et **Get a key**, qui ouvre la page où en créer une. Une fois une clé enregistrée, sa ligne a **Remove**, qui l'oublie.
- **Google Vertex AI**, de deux façons au choix:
  - **Express mode key**: **Use a key…**, puis collez une clé du mode express de Vertex AI, que Google donne aux comptes Gmail.
  - **Google Cloud with gcloud**, pour une organisation qui refuse les clés: dans un terminal, lancez `gcloud auth application-default login`. Puis cliquez sur **Use a project…**, saisissez l'identifiant de votre projet Google Cloud, et enregistrez.

## Choisir le modèle d'IA et l'effort

Sous le champ où vous écrivez, la zone de message a trois sélecteurs: le modèle d'IA, l'effort, et **Build** ou **Plan**, que l'écran de démarrage ne montre pas quand vous partez d'un template (voir [Décrire un site ou une app à partir de zéro](/fr/docs/describe-a-website/#planifier-puis-construire)).

- Le sélecteur de modèle liste les modèles d'IA des comptes que vous avez connectés, groupés par compte. Son dernier élément, **Connect another account…**, ouvre la page Accounts.
- L'effort, c'est à quel point l'agent réfléchit avant d'agir: **Low**, **Medium**, **High**, et pour certains modèles d'IA **Extra high** et **Max**. Plus l'effort est grand, plus l'agent est soigneux, et plus il est lent. Un modèle d'IA sans niveaux d'effort, comme Devstral 2, n'a pas de sélecteur d'effort.

Chaque site ou app garde son propre modèle d'IA et son propre effort, et vous pouvez les changer à tout moment de la conversation. Ceux avec lesquels démarre un nouveau site ou une nouvelle app se règlent dans **Settings › Accounts › For new websites and apps**.

Si vous faites passer un site ou une app d'un modèle Claude à celui d'un autre fournisseur, ou l'inverse, le nouvel agent démarre avec un résumé de la conversation, et lit ses fichiers. Entre deux modèles des autres fournisseurs, la conversation continue simplement.

## Noms et images

Également sous **For new websites and apps**:

- **Model for names**: un petit modèle d'IA nomme chaque nouveau site ou nouvelle app d'après votre description. **Automatic** prend le petit modèle d'IA de son compte.
- **Model for images**: l'agent peut générer des images quand un compte Gemini, Vertex AI, OpenAI ou OpenRouter est connecté, quel que soit le modèle d'IA qui construit votre site ou votre app. Votre fournisseur vous facture chaque image. Un abonnement ChatGPT, un compte Claude ou une clé Mistral AI ne génère pas d'images: sans l'un des quatre autres, l'agent n'utilise que des photos sous licence libre. Sur OpenRouter, GPT Image 2 ne sait pas faire une image à partir d'autres images: l'agent demande alors celle-là à Nano Banana 2.1, sur la même clé.

## Quand un compte ne fonctionne plus

Spaka essaie vos clés OpenAI, Gemini, OpenRouter et Mistral AI à son lancement, et apprend l'état des autres comptes quand un message échoue. Ce que vous voyez dépend de ce qu'un autre compte marche encore ou non.

- **Aucun compte ne marche**: l'écran de démarrage devient la liste des comptes, celui en panne en tête avec ce qui ne va pas. Cliquez sur **Sign in again** quand une connexion a pris fin, ou sur **Replace the key…** quand une clé a été refusée (**Remove** l'oublie). Vos sites restent dans la barre latérale.
- **Un autre compte marche**, ou c'est la connexion internet: un bandeau au-dessus de la zone de message dit ce qui ne va pas, avec de quoi le réparer: **Sign in again**, **Replace the key…**, ou **Try again** quand Spaka ne joint pas le fournisseur. Vous pouvez aussi choisir un autre modèle en dessous. L'envoi attend que ce soit réglé.

Pour Vertex AI avec gcloud, lancez `gcloud auth application-default login` dans un terminal, puis cliquez sur **Check again**.

Ensuite: [partir d'un template](/fr/docs/start-from-a-template/) ou [décrire un site ou une app à partir de zéro](/fr/docs/describe-a-website/).
