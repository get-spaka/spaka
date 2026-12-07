---
title: Connecter votre IA
description: Connectez votre compte Claude, ChatGPT, OpenAI, Gemini ou Vertex AI pour que l'agent de Spaka puisse créer vos sites et vos apps.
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

Vous pouvez en connecter plusieurs, et chaque site ou app garde son propre modèle d'IA.

## Connecter un compte au premier lancement

La première fois que vous ouvrez Spaka, l'écran **Welcome to Spaka** liste les comptes sous **Connect your AI**. Cliquez sur le bouton de la ligne de celui que vous avez:

- **Claude**: **Sign in…**, puis **Sign in with your Claude plan**, **Sign in with the Claude Console** ou **Use an API key**.
- **ChatGPT**: **Sign in…**.
- **OpenAI** et **Gemini**: **Use a key…**, puis collez la clé. **Get a key** ouvre la page où en créer une.
- **Vertex AI**: **Connect…**, puis collez une clé du mode express, ou saisissez l'identifiant de votre projet Google Cloud (voir [les paramètres](#connecter-ou-changer-de-compte-dans-les-paramètres) pour gcloud).

Une connexion ouvre la page du fournisseur dans votre navigateur. Connectez-vous-y, puis revenez dans Spaka, qui affiche **Cancel** pendant ce temps; pour Claude, aussi **Open the sign-in page**, au cas où vous l'auriez fermée. Une clé s'enregistre avec **Save**, conservée chiffrée sur cet ordinateur.

Une fois un compte connecté, l'écran d'accueil ne revient plus. **Skip for now** le ferme aussi: l'écran de démarrage affiche alors **Connect an account** au-dessus de la zone de message, avec les mêmes connexions et **Use an API key**, jusqu'à ce que vous en connectiez un.

Spaka ne voit jamais votre mot de passe. Si vous utilisez déjà Claude ailleurs sur cet ordinateur, vous vous connectez quand même une fois dans Spaka: l'agent garde sa propre connexion et ses propres conversations, et démarre sans aucun de vos réglages, compétences ou connecteurs Claude.

## Connecter ou changer de compte dans les paramètres

Ouvrez les paramètres (le bouton **Settings** au pied de la barre latérale, ou ⌘, sur Mac et Ctrl+, sur Windows) et choisissez **Accounts**:

- **Claude**: **Sign in…** pour votre abonnement Claude, ou **Claude API key** avec **Use a key…**.
- **ChatGPT**: **Sign in…**, puis **Sign out** pour le déconnecter.
- **API keys**: **OpenAI API key** et **Gemini API key**, chacune avec **Use a key…**. **Remove** oublie une clé.
- **Google Vertex AI**, de deux façons au choix:
  - **Express mode key**: **Use a key…**, puis collez une clé du mode express de Vertex AI, que Google donne aux comptes Gmail.
  - **Google Cloud with gcloud**, pour une organisation qui refuse les clés: dans un terminal, lancez `gcloud auth application-default login`. Puis cliquez sur **Use a project…**, saisissez l'identifiant de votre projet Google Cloud, et enregistrez.

## Choisir le modèle d'IA et l'effort

Sous le champ où vous écrivez, la zone de message a trois sélecteurs: le modèle d'IA, l'effort, et **Build** ou **Plan**, que l'écran de démarrage ne montre pas quand vous partez d'un template (voir [Décrire un site ou une app à partir de zéro](/fr/docs/describe-a-website/#planifier-puis-construire)).

- Le sélecteur de modèle liste les modèles d'IA des comptes que vous avez connectés, groupés par compte. Son dernier élément, **Connect another account…**, ouvre la page Accounts.
- L'effort, c'est à quel point l'agent réfléchit avant d'agir: **Low**, **Medium**, **High**, et pour certains modèles d'IA **Extra high** et **Max**. Plus l'effort est grand, plus l'agent est soigneux, et plus il est lent.

Chaque site ou app garde son propre modèle d'IA et son propre effort, et vous pouvez les changer à tout moment de la conversation. Ceux avec lesquels démarre un nouveau site ou une nouvelle app se règlent dans **Settings › Accounts › For new websites and apps**.

Si vous faites passer un site ou une app d'un modèle Claude à celui d'un autre fournisseur, ou l'inverse, le nouvel agent démarre avec un résumé de la conversation, et lit ses fichiers. Entre deux modèles des autres fournisseurs, la conversation continue simplement.

## Noms et images

Également sous **For new websites and apps**:

- **Model for names**: un petit modèle d'IA nomme chaque nouveau site ou nouvelle app d'après votre description. **Automatic** prend le petit modèle d'IA de son compte.
- **Model for images**: l'agent peut générer des images quand un compte Gemini, Vertex AI ou OpenAI est connecté, quel que soit le modèle d'IA qui construit votre site ou votre app. Votre fournisseur vous facture chaque image. Un abonnement ChatGPT ou un compte Claude ne génère pas d'images: sans compte Gemini, Vertex AI ou OpenAI, l'agent n'utilise que des photos sous licence libre.

## Quand un compte ne fonctionne plus

Si une clé est refusée ou qu'une connexion a pris fin, la conversation le dit: « Spaka is not signed in to Claude yet. Sign in to continue. » pour Claude, « The model of this website or app could not reach its account » pour les autres fournisseurs. Reconnectez-le dans **Settings › Accounts**, puis renvoyez votre message. Pour Vertex AI avec gcloud, le message vous demande de relancer `gcloud auth application-default login`.

Ensuite: [partir d'un template](/fr/docs/start-from-a-template/) ou [décrire un site ou une app à partir de zéro](/fr/docs/describe-a-website/).
