---
title: Un agent sur votre ordinateur, avec votre IA
description: L'agent de Spaka tourne sur votre machine, avec Claude par le Claude Agent SDK et les autres fournisseurs par un harness propre à Spaka. Ce que j'ai mesuré pour les choisir, comment l'agent est confiné, et ce qui reste sur votre ordinateur.
date: 2026-12-02
author: Matt
---

L'agent de Spaka, le programme qui écrit votre site, tourne sur votre ordinateur, dans l'app. Le modèle d'IA auquel il s'adresse tourne chez votre fournisseur, sous votre compte. Tout le reste se passe ici : les fichiers, les commandes shell, l'aperçu, les vérifications. Voici comment ça marche, ce que j'ai mesuré, et où sont les limites.

## Deux façons de piloter un modèle d'IA

Claude tourne avec le Claude Agent SDK d'Anthropic et le binaire officiel d'Anthropic, non modifié ; l'app garde même la signature d'Anthropic dessus. Vous vous connectez par le parcours de connexion d'Anthropic lui-même avec votre abonnement Claude, ou vous donnez une clé d'API. Spaka n'affiche jamais d'écran de connexion à Claude qui lui serait propre, et ne lit, ne stocke ni ne relaie jamais vos identifiants Claude.

Tous les autres fournisseurs tournent dans un harness propre à Spaka, construit sur les bibliothèques de Pi, sous licence MIT. Il accepte un abonnement ChatGPT Plus ou Pro par Sign in with ChatGPT, le programme d'OpenAI pour les apps, une clé d'API OpenAI, une clé d'API Gemini de Google AI Studio, ou Vertex AI. Ces clés et ces jetons sont chiffrés par le trousseau de votre système. Google n'offre aux apps aucun moyen d'utiliser un abonnement Google AI ; pour Gemini, c'est donc votre clé.

L'agent ne reprend rien de votre propre configuration : ni connecteurs, ni skills, ni mémoire, ni réglages de votre Claude à vous, et ses conversations n'y apparaissent jamais. C'était une mesure avant d'être une règle : lors du premier essai, un agent qui héritait des connecteurs d'un compte claude.ai mettait 1,8 seconde à démarrer au lieu de 0,4, et transportait 215 000 tokens de définitions d'outils.

## Ce que j'ai mesuré pour choisir

L'aperçu en direct a tout décidé. Spaka montre la page pendant que l'agent l'écrit : il lui faut donc le contenu de chaque fichier à mesure que le modèle d'IA le génère, pas une fois qu'il a fini.

Mi-novembre, j'ai essayé cinq harness tout faits sur la même demande, la page de lancement d'un produit. Claude par l'Agent SDK (Sonnet 5.5) commençait à montrer la page à 5,9 secondes et la terminait à 23,6. Les autres :

- Codex ne transmettait rien de ce qu'écrit son mode code : la page arrivait d'un coup, 50 à 60 secondes après la demande.
- opencode ne publiait l'entrée d'un outil qu'une fois l'appel terminé.
- Gemini CLI et Antigravity, par l'Agent Client Protocol (ACP), envoyaient chaque fichier en entier.
- Pi transmettait les arguments d'un appel d'outil à mesure qu'OpenAI les envoyait. Avec GPT-6.1 Sol, la page commençait à 6,3 secondes et ne restait jamais figée plus de 2,6 secondes.

Pi préservait l'aperçu, mais la vitesse dépend du modèle d'IA : Sol terminait sa page en 53 à 56 secondes par OpenRouter, en 92 avec un abonnement ChatGPT Plus. Sol écrivait environ 80 tokens par seconde, Claude environ 200, Gemini 4 Hydrogen environ 300.

Deux voies ont été écartées pour d'autres raisons. Pi a sa propre connexion à Claude, mais il se présente à Anthropic comme le client d'Anthropic lui-même, ce que les conditions d'Anthropic interdisent ; Claude reste donc sur le binaire officiel. Les conditions d'Antigravity interdisent à une app de le piloter avec une connexion Google, et il n'a aucune licence qui permettrait à Spaka de le distribuer.

Gemini a demandé une série d'essais de plus. L'API Gemini envoie un appel d'outil en entier, si bien que la page d'Hydrogen arrivait d'un coup, après 27 secondes où rien ne bougeait. Faire écrire les fichiers par l'IA dans le texte de sa réponse, que tous les fournisseurs transmettent au fil de l'eau, égalait le rythme de Claude ; je l'ai écarté quand même, pour que les fichiers passent toujours par des outils, comme avec Claude. À la place, avec une clé AI Studio, Gemini écrit un long fichier en plusieurs appels, chacun arrivant dès qu'il est complet : avec un effort faible, la page commence à 6,7 secondes et elle est complète à 21,9. Vertex AI, lui, transmet bien les arguments d'un appel au fil de l'eau, comme OpenAI.

Fin novembre, je suis revenu à ACP : mon premier rapport disait que le protocole ne peut pas transporter un fichier pendant qu'il s'écrit, et c'était faux. Il le peut, si l'adaptateur de l'agent renvoie l'entrée à mesure qu'elle grandit. Mesurées à nouveau, les meilleures voies sont restées les mêmes : l'Agent SDK pour Claude (par l'adaptateur ACP de Claude tel qu'il est publié, aucun des 33 fichiers ne s'est construit peu à peu dans l'aperçu), et le harness Pi pour OpenAI, ainsi que pour Gemini sur Vertex AI.

## Un agent, deux harness

Deux harness pourraient donner deux agents de qualité inégale ; le côté Claude sert donc de référence, et le harness Pi le suit. Ses outils prennent les paramètres du binaire officiel, les longues conversations sont compactées à l'approche de la limite du modèle d'IA, et une erreur passagère, comme une limite de requêtes, est retentée jusqu'à trois fois, de façon visible. La recherche web passe par la recherche propre à chaque fournisseur, si bien que vos requêtes restent chez votre fournisseur.

Vous pouvez changer de modèle d'IA au sein d'un même site. Entre Claude et un autre fournisseur, le nouvel agent reçoit un résumé de la conversation ; entre deux modèles d'IA du harness Pi, la conversation continue simplement.

## Le mode plan et les questions

Par défaut, l'agent construit dès votre premier message. À côté du modèle d'IA et de l'effort, il y a un sélecteur Build / Plan. En mode plan, l'agent ne change rien : il lit, pose ses questions, puis remet un plan court, avec les pages et leurs sections, les couleurs et les polices, et ce qu'il va inventer. Vous le modifiez en répondant avec vos propres mots, ou vous l'approuvez avec Build, et il construit dans le même tour.

Les questions arrivent sous forme de cartes : jusqu'à quatre questions, chacune avec deux à quatre réponses décrites, la recommandée en premier, et toujours de la place pour vos propres mots. Skip laisse l'agent retenir sa recommandation. Il ne pose de questions de lui-même que lorsque le choix vous revient et qu'il coûterait cher de le deviner ou de le défaire, comme supprimer une page, et en une seule carte par tour au plus. Pendant qu'une question attend, vous pouvez modifier la page à la main, et l'agent est informé de ce que vous avez changé.

## Le bac à sable sur macOS

Sur macOS, l'agent ne vous demande jamais d'approuver une commande. La plupart des gens ne savent pas juger une commande shell, alors une demande d'autorisation ne protège de rien ; le confinement, si.

Chaque commande shell que lance l'agent tourne dans le bac à sable du système d'exploitation. L'agent n'écrit que dans le dossier du site et dans le dossier temporaire du système, et ne lit que ces dossiers-là et les fichiers système dont ses commandes ont besoin. Un test avec le vrai agent l'a confirmé : le dossier personnel n'était ni lisible ni modifiable, et l'accès au trousseau de session a été refusé.

J'ai d'abord fait tourner Claude dans son mode auto par-dessus le bac à sable : un classificateur y juge chaque commande risquée. Il ajoutait environ une seconde par commande et ne formait pas une barrière : lors d'un essai, il a laissé s'exécuter un script téléchargé dans quatre tentatives sur six. Sur macOS, c'est maintenant le bac à sable seul qui décide. Le harness Pi lance ses commandes sous un profil de bac à sable propre à Spaka, qui limite aussi la lecture : lors des essais de harness, un profil qui ne limitait que l'écriture a laissé un agent lister des dossiers hors du projet, dont l'un contenait des clés d'API.

Le réseau reste ouvert, pour que l'agent puisse récupérer une bibliothèque ou lire une page. Un agent trompé par une page malveillante pourrait envoyer les fichiers de votre site quelque part, mais rien d'autre.

Un connecteur qui lance un programme sur votre ordinateur tourne hors du bac à sable ; celui qu'on trouve dans un site que vous avez reçu reste donc désactivé tant que vous n'avez pas approuvé sa commande.

## Les limites sur Windows

Si Windows est en bêta, c'est surtout pour cette raison : il n'y a pas de bac à sable pour les commandes de l'agent. Le shell est Git Bash, fourni par Git for Windows, que Spaka vous demande au premier lancement. Avec Claude, le mode auto juge chaque commande risquée. Avec les autres fournisseurs, les simples commandes de fichiers sur les fichiers du site lui-même s'exécutent tout de suite, et toute autre commande vous est montrée sur une carte, pour que vous l'autorisiez ou la refusiez. Ce filtre n'est pas un confinement, et les notes de version ne le présentent pas comme tel.

## Ce qui reste sur votre ordinateur

Jusqu'à ce que vous publiiez, votre site est un dossier de fichiers ordinaires dans Documents/Spaka, affiché dans l'aperçu par un serveur qui n'écoute que sur 127.0.0.1. Son historique est gardé dans les données propres à Spaka. Les secrets, comme la clé d'un service de paiement, sont chiffrés par le trousseau de votre système et jamais écrits dans les fichiers du site ; l'agent connaît leurs noms, pas leurs valeurs.

Ce qui sort : ce que l'agent envoie à votre fournisseur pour faire son travail, ce qui est bien le but ; ses recherches web, par ce fournisseur ; les recherches d'images dans des collections libres ; les templates que vous téléchargez. Spaka envoie aussi des statistiques d'utilisation anonymes, une quinzaine de types d'événements, jamais un texte, un nom de fichier, une adresse ou le contenu de votre site, et vous pouvez les désactiver dans les réglages.
