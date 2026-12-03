---
title: Comment nous avons fait 38 templates
description: Spaka est livré avec 38 templates, faits en cinq vagues. Comment chacun a été briefé, approuvé, construit, vérifié, photographié et publié à part, et ce que les vérifications ont trouvé.
date: 2026-12-02
author: Matt
---

Dans Spaka, un template est un site complet, avec son propre design. Vous parlez de votre activité à l'agent ; il réécrit les textes, remplace les images et garde les pages que vous voulez, tandis que le design reste. Le design est donc le produit : il doit avoir l'air d'avoir été fait cette année par un studio, et rester modifiable par quelqu'un qui ne code pas.

Il y en a 38 aujourd'hui : 22 pour des entreprises, 5 portfolios, 4 événements, 3 apps, 2 blogs et 2 pages de lancement.

## Des vagues, et un brief avant tout

L'objectif que je m'étais fixé au départ : 30 à 50 templates, faits par vagues, et surtout inventifs et animés.

Une vague, c'est un ensemble de templates briefés et approuvés ensemble, puis construits. Il y en a eu cinq : huit templates dans chacune des trois premières, quatre dans la quatrième, neuf dans la cinquième. Le 38e, Swash, est arrivé seul, avec le travail sur le code serveur.

Dans une vague, deux templates ne partagent jamais un sujet, une police ou un effet signature, et depuis la cinquième vague, jamais un geste non plus. L'effet signature, c'est le mouvement qui n'appartient qu'à un seul template : la voie de Chalk, tracée de prise en prise tout au long des pages d'une salle d'escalade, ou l'enveloppe de Kindly qui s'ouvre sur un faire-part de mariage. Le geste, c'est la composition forte, unique, dont on se souvient dès le premier écran : une typographie géante, une photo bord à bord, un écran partagé, un index. Les polices ne sont pas partagées d'une vague à l'autre non plus : les 38 templates utilisent 96 polices libres, et aucune ne sert dans deux templates.

Chaque template commence par un brief, une page que j'approuve avant que rien ne soit construit : l'entreprise fictive pour laquelle les textes sont écrits, les tendances dont il s'inspire, son geste, sa typographie et sa palette, son niveau de mouvement, ses pages et leurs sections, et ce qui varie vraiment d'une entreprise à l'autre, comme la façon dont les clients réservent une table : en ligne, par téléphone, ou sans réservation.

Pour l'écrire, l'agent étudie d'abord au moins huit sites actuels de cette catégorie, et ne garde que les tendances vues sur au moins deux d'entre eux. Ce sont des inspirations, jamais des sources : un template qu'on pourrait poser à côté de sa source et reconnaître serait une copie.

Chaque template terminé a sa ligne dans un inventaire, que tout nouveau brief consulte d'abord. Avant la cinquième vague, cet inventaire m'a montré ce que je n'avais pas vu en regardant les templates un par un : quinze premiers écrans cadrés de la même façon, titre à gauche, image à droite. Il a aussi révélé cinq gestes qu'aucun template n'avait utilisés, et pas un seul template immobile. La cinquième vague a été planifiée à partir de cette liste.

## Le niveau de mouvement

Les premières vagues séparaient les templates « standard » et les templates « originaux ». Cette étiquette ne vous apprenait rien d'utile, alors elle a disparu. Chaque brief fixe désormais un niveau de mouvement selon le caractère de l'entreprise : immobile, doux, expressif ou orchestré, les quatre niveaux que l'agent utilise aussi pour les sites qu'il construit sans template. Les templates en ont un cinquième rien qu'à eux, immersif, où toute la page est une histoire racontée à mesure que vous faites défiler : un défilement horizontal, des transitions entre les pages, une scène WebGL.

Le site d'un cabinet d'avocats bouge à peine ; la saison d'un théâtre peut faire descendre chaque spectacle des cintres. Sur les 38 : 1 immobile, 15 doux, 8 expressifs, 8 orchestrés, 6 immersifs. Quel que soit le niveau, chaque page se lit sur un téléphone et reste complète avec les animations réduites, ainsi qu'en mode édition, où aucun script ne tourne.

Le mouvement repose sur le CSS et sur des bibliothèques open source. GSAP est écarté : sa licence exclut les outils qui font concurrence à Webflow, ce que fait tout outil de création de sites.

## La construction

Les templates ont été construits avec un agent de code, dans le dépôt de Spaka, en suivant un skill écrit pour ce travail : étudier les tendances, écrire le brief, construire, ajouter les images, vérifier, photographier. Chaque template avait son propre agent, dans son propre worktree et sa propre branche git, en général trois à la fois. J'ai relu chacun d'eux, puis je les ai fusionnés un par un.

Un template est un site Spaka ordinaire, plus un manifeste. Ses sections partent souvent des blocs de la galerie, restylés selon le brief. Ses couleurs, ses polices et l'arrondi de ses coins viennent du thème : l'onglet Theme restyle donc toujours tout le site.

Chaque template contient aussi deux documents pour l'agent. Le guide du template dit comment l'adapter, page par page, avec les choix à vous demander quand votre message les laisse ouverts. Les notes de design restent ensuite avec votre site : la typographie, les couleurs, et comment activer chaque effet sur une nouvelle section.

Les images sont réelles. Sur les 834 fichiers d'images des templates, 557 viennent de Wikimedia Commons et 186 d'Openverse, sous CC0, domaine public, CC BY ou CC BY-SA, chacun avec ses crédits à côté. Le flash de tatouage de Transfer a été dessiné pour lui. Dans la cinquième vague, un brief pouvait demander une image générée là où elle servait mieux le style qu'une photo : il y en a 48, dans huit templates, et aucune ne montre une équipe, une personne réelle, un logo ou du texte. Les plats d'un restaurant ont été générés sur un fond magenta uni, puis détourés par un script, pour pouvoir passer devant son nom.

## Vérifications et photos

Chaque template passe une vérification de format, qui porte aussi sur la licence de chaque image (rien de non commercial, rien qui interdise les modifications) et sur ses packages, vérifiés en ligne auprès du registre de npm, d'OSV et de deps.dev.

Ensuite, il est photographié. La commande de prise de vue lance l'app en arrière-plan, sans fenêtre et sans prendre le focus, et photographie chaque page, en mouvement, pour l'écran de démarrage de Spaka. Elle refait aussi le rendu de chaque page, deux fois, à la largeur d'un ordinateur et à celle d'un téléphone, comme le fait l'aperçu après une modification, et échoue si quelque chose de visible finit masqué. Cette vérification vient d'un vrai bug : au début, après une modification, les animations d'apparition laissaient leur texte invisible dans six des huit premiers templates.

Quand l'agent regarde une page qu'il a construite, Spaka mesure ce qui ne va pas à l'écran : débordements, texte coupé, éléments encore masqués, images qui n'ont pas chargé, liens morts. J'ai passé ces mesures sur toutes les pages des huit premiers templates, à trois tailles d'écran, de haut en bas : 858 coups d'œil. Elles ont trouvé trois vrais défauts : les lignes de l'index de Folio et les scènes de Marquee étaient plus larges qu'une tablette, et la fenêtre inclinée de Beacon plus large qu'un téléphone.

Les premiers templates ont aussi été adaptés par le vrai agent : Reel pour un atelier de céramique à Lisbonne, Corner pour une fromagerie à Toulouse, en français, deux à trois minutes chacun. Un essai plus tardif a changé la façon dont l'adaptation fonctionne : en adaptant Ember en un seul tour, Claude a mis 550 secondes avant que vous voyiez quoi que ce soit. Désormais, un template est adapté un type de page à la fois, la page d'accueil d'abord, et vous regardez chacun avant le suivant.

## Publiés un par un

Au début, les templates étaient livrés dans des releases GitHub, chaque template dans chaque release. Une release contient au plus 1 000 fichiers et chaque template en prend trois : le catalogue se serait donc arrêté à environ 333 templates, et chaque release renvoyait tous les templates, modifiés ou non.

Désormais, chaque template est publié à part, sur `templates.spaka.app`. Chaque version a un dossier écrit une seule fois : un verrou sur le stockage refuse de l'écraser ou de le supprimer, même à la tâche de publication. Quand un template est fusionné, la tâche envoie les versions qui manquent au catalogue en ligne, puis le catalogue en dernier, pour qu'il ne cite jamais un fichier absent. Une pull request qui modifie un template sans augmenter sa version échoue : une version publiée ne change jamais.

Chaque template tient un `CHANGELOG.md`, une entrée par version, chaque ligne typée comme un commit conventionnel (`feat`, `fix`, `style`…). L'app embarque le catalogue et les photos, et ne télécharge un template que lorsque vous l'affichez en grand ou le choisissez, en le vérifiant avec la somme de contrôle du catalogue.

## Swash, le 38e

Swash est une école de surf pour débutants, et le premier template avec du code sur son serveur. Son premier écran donne l'état de la mer du jour d'après les prévisions de houle et de vent d'Open-Meteo. Chaque créneau de cours affiche les places restantes, une réservation les prend en une seule requête SQL qui rend le surbooking impossible, et le planning existe aussi en fichier de calendrier. L'API gratuite d'Open-Meteo est réservée à un usage non commercial ; le guide vous prévient donc qu'un site d'entreprise publié a besoin de son abonnement.

## La suite

D'autres templates viendront de la même façon : briefés ensemble, puis construits, vérifiés et publiés un par un. Avec le temps, j'aimerais que vous puissiez proposer vos propres templates, faits dans l'app et envoyés par pull request. Cette étape n'est pas encore conçue.
