---
title: Un agent sur votre ordinateur, avec votre IA
description: La plupart des agents d'IA vous demandent d'approuver leurs commandes, et la plupart des gens ne savent pas les juger. Pourquoi l'agent de Spaka ne demande jamais, ce qu'il peut atteindre sur Mac et sous Windows, et ce qui quitte votre ordinateur.
date: 2026-12-02
author: Matt
---

Un agent qui crée un site ou une app lance des commandes sur votre ordinateur : il convertit une image, récupère une bibliothèque, passe un script sur cinquante fichiers. La plupart des agents de code s'arrêtent avant chacune et vous montrent la commande, avec un bouton pour l'autoriser. Si vous ne savez pas lire une commande shell, comme la plupart des gens, vous cliquez sur Autoriser à chaque fois, et la question ne protège rien.

## Ce que nous avons essayé d'abord

Nous avons d'abord laissé Claude juger ses propres commandes : un classifieur examine chaque commande risquée et laisse passer celles qu'il juge sûres. Cela ajoutait environ une seconde à chaque commande, et ce n'était pas un mur : lors de notre test, il a laissé tourner un script téléchargé quatre fois sur six.

L'agent de Spaka ne demande donc jamais rien. Ce qui vous protège, c'est l'endroit où ses commandes peuvent tourner.

## Sur Mac

Chaque commande tourne dans le bac à sable du système. Elle n'écrit que dans le dossier de votre site ou de votre app et dans un dossier temporaire, ne lit rien d'autre de votre dossier personnel, ni rien sur vos autres disques. Quand nous avons demandé au vrai agent d'aller chercher le dossier personnel et le trousseau, les deux sont restés hors d'atteinte.

Le réseau reste ouvert, pour que l'agent puisse récupérer une bibliothèque ou lire une page. C'est le risque que nous avons choisi : un agent trompé par une page malveillante pourrait envoyer les fichiers de votre site ou de votre app quelque part, mais rien d'autre de votre dossier personnel.

## Sous Windows

Windows n'offre aucun bac à sable qu'une app puisse utiliser sans droits d'administrateur, et Spaka s'installe sans eux. Nous en avons donc construit un, avec des droits que Spaka restreint lui-même. Les commandes de l'agent n'écrivent que dans le dossier de vos sites et de vos apps, et ne lisent rien d'autre de votre dossier utilisateur. Il tient moins bien que sur Mac : l'agent d'un site ou d'une app peut atteindre tous les autres, et il peut lire vos autres disques. Windows est en bêta pour l'instant.

## La seule chose que Spaka demande

Un connecteur qui lance un programme sur votre ordinateur tourne hors du bac à sable. Celui qui arrive avec un site ou une app qu'on vous a envoyé reste donc désactivé jusqu'à ce que vous l'approuviez.

## Votre IA, et ce qui quitte votre ordinateur

Le modèle d'IA lui-même tourne chez votre fournisseur, sous votre propre compte : Claude avec un abonnement ou une clé d'API, ChatGPT avec une formule Plus ou Pro, ou une clé OpenAI, Gemini ou Vertex AI. La vitesse à laquelle la page apparaît dépend de ce modèle d'IA : lors de nos mesures sur un Mac en novembre, Claude Sonnet 5.5 terminait une page de lancement en vingt-quatre secondes environ, et GPT-6.1 Sol, avec une clé d'API, en une minute environ.

Vos clés restent chiffrées par le trousseau de votre système, comme les secrets de votre site ou de votre app, par exemple la clé d'un service de paiement : l'agent connaît leur nom, jamais leur valeur. Avant que vous publiiez, ce qui quitte votre ordinateur, c'est ce que l'agent envoie à votre fournisseur, les demandes d'images générées, ses recherches d'images et les pages qu'il lit, ce qui va aux connecteurs que vous ajoutez, les templates que vous téléchargez, les bibliothèques que l'agent installe, et les mises à jour de Spaka.

Spaka envoie aussi des statistiques d'utilisation anonymes, sans aucun identifiant et jamais le contenu de votre site ou de votre app. Désactivez-les dans **Settings**, à la page **Privacy**, avec **Share anonymous usage statistics**.
