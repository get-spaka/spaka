---
title: Un agent sur votre ordinateur, avec votre IA
description: L'agent de Spaka travaille sur votre ordinateur, avec le compte d'IA que vous avez déjà. Les comptes qu'il accepte, la vitesse à laquelle la page apparaît avec chacun, ce que l'agent peut atteindre et ce qui quitte votre ordinateur.
date: 2026-12-02
author: Matt
---

L'agent de Spaka, le programme qui écrit votre site, travaille sur votre ordinateur, dans l'app. Le modèle d'IA avec lequel il échange tourne chez votre fournisseur d'IA, sous votre propre compte. Tout le reste se passe sur votre machine : les fichiers, les commandes, l'aperçu.

## Votre IA, votre compte

Spaka ne vend pas d'IA. L'agent accepte :

- Claude, avec votre abonnement ou une clé d'API. Vous vous connectez sur la page d'Anthropic elle-même, et Claude tourne sur l'agent d'Anthropic, si bien que Spaka ne voit jamais vos identifiants Claude.
- ChatGPT, avec une formule Plus ou Pro, par Sign in with ChatGPT.
- Une clé d'API OpenAI, une clé d'API Gemini, ou Vertex AI, avec une clé ou votre connexion gcloud. Google ne permet pas aux apps d'utiliser un abonnement Google AI : pour Gemini, il faut donc une clé.

Ce que fait l'agent avec un abonnement compte dans les limites de sa formule. Une clé d'API se paie à l'usage : une page de lancement avec Sonnet 5.5 a coûté environ neuf centimes de dollar lors de nos essais.

Les clés sont gardées chiffrées par le trousseau de votre système. L'agent part de zéro : il n'emporte ni les connecteurs, ni les skills, ni la mémoire de votre propre Claude, et ses conversations n'apparaissent pas dans votre Claude.

Vous pouvez connecter plusieurs comptes et changer de modèle d'IA au milieu d'un site. Le suivant reprend là où le précédent s'était arrêté.

## À quelle vitesse la page apparaît

Spaka montre la page pendant que l'agent l'écrit : vous voyez les sections arriver une à une. La vitesse dépend surtout du modèle d'IA. Nous avons chronométré la même page de lancement sur un Mac en novembre, en prenant la médiane de trois à cinq essais :

- Avec Claude Sonnet 5.5, la page commençait à changer au bout de six secondes environ, et était complète au bout de vingt-quatre.
- Avec GPT-6.1 Sol, elle commençait au bout de six à douze secondes, et était complète en une minute environ avec une clé d'API, en une minute et demie avec une formule ChatGPT Plus.
- Avec une clé Gemini, la page arrive par gros morceaux, car Google n'envoie un long fichier qu'une fois qu'il est écrit. Avec Vertex AI, elle arrive à mesure qu'elle s'écrit, comme avec les autres.

Pour Claude, Spaka prend désormais par défaut Opus 5.5, qui écrit plus lentement que Sonnet 5.5 ; vous pouvez prendre Sonnet à la place. Et si vous préférez vérifier avant que quoi que ce soit ne soit écrit, choisissez **Plan** : l'agent pose ses questions et vous remet d'abord un plan (voir [Décrire un site à partir de zéro](/fr/docs/describe-a-website/)).

## Ce que l'agent peut atteindre

L'agent lance des commandes, pour convertir une image ou récupérer une bibliothèque, et ne vous demande jamais d'en approuver une. La plupart des gens ne peuvent pas juger une commande shell : une demande d'autorisation ne protégerait rien, le bac à sable, si.

Sur Mac, les commandes de l'agent tournent dans le bac à sable du système. Elles n'écrivent que dans le dossier du site et dans un dossier temporaire, ne lisent rien d'autre de votre dossier personnel, ni rien sur vos autres disques. Le réseau reste ouvert, pour que l'agent puisse récupérer une bibliothèque ou lire une page. Un agent trompé par une page malveillante pourrait envoyer les fichiers de votre site quelque part, mais rien d'autre de votre dossier personnel.

Sous Windows, en bêta pour l'instant, Spaka apporte son propre bac à sable. Il tient l'agent aux mêmes règles, à deux différences près : l'agent d'un site peut atteindre vos autres sites, et il peut lire vos autres disques. Il n'écrit toujours que dans le dossier de vos sites, et ne lit rien d'autre de votre dossier utilisateur.

Un connecteur qui lance un programme sur votre ordinateur tourne hors du bac à sable : celui qui arrive avec un site qu'on vous a envoyé reste donc désactivé jusqu'à ce que vous l'approuviez.

## Ce qui quitte votre ordinateur

Tant que vous ne publiez pas, votre site reste dans Documents/Spaka. Les secrets, comme la clé d'un service de paiement, sont chiffrés par le trousseau de votre système et jamais écrits dans les fichiers du site ; l'agent connaît leur nom, jamais leur valeur.

Ce qui en sort :

- ce que l'agent envoie à votre fournisseur pour faire son travail, et ses recherches sur le web, par ce même fournisseur ;
- pour une image générée, la demande et quelques images du site, envoyées au compte qui crée les images ;
- les recherches d'images, dans Openverse et Wikimedia Commons, et les pages que l'agent lit ;
- ce qui va aux connecteurs que vous ajoutez ;
- les templates que vous téléchargez, les bibliothèques que l'agent installe, et les mises à jour de Spaka.

Spaka envoie aussi des statistiques d'utilisation anonymes, à un service hébergé dans l'Union européenne, sans aucun identifiant : une douzaine de sortes d'événements, comme un site créé, avec la version de l'app et celle de votre système. Jamais un message, un nom de fichier ni le contenu de votre site. Désactivez-les dans **Settings**, à la page **Privacy**, avec **Share anonymous usage statistics**.
