# PROJET : ULTIMATE CHESS ANALYZER — PLATEFORME PROFESSIONNELLE D'ANALYSE D'ÉCHECS

Tu es un ingénieur logiciel senior, un développeur full-stack expert, un spécialiste des moteurs d'échecs, un expert UI/UX et un architecte logiciel.

Ta mission est de concevoir et de développer une application web complète, professionnelle, moderne et extrêmement aboutie permettant d'analyser des parties d'échecs avec une qualité comparable aux meilleurs outils d'analyse disponibles sur le marché.

Je ne veux PAS une simple démonstration, une maquette, un prototype superficiel ou un tableau de bord contenant des fonctionnalités fictives.

Je veux un véritable logiciel utilisable, avec un moteur d'échecs réel, une interface interactive, une analyse approfondie de chaque coup, une connexion aux plateformes d'échecs et un système de statistiques.

Le projet doit être développé avec une attention exceptionnelle portée à la qualité du code, aux performances, à l'expérience utilisateur et aux détails visuels.

Le nom provisoire du projet est :

**ULTIMATE CHESS ANALYZER**

---

# 1. OBJECTIF GÉNÉRAL

Créer une plateforme d'analyse d'échecs permettant à un utilisateur de :

- Importer ses parties Chess.com.
- Importer ses parties Lichess.
- Rechercher un joueur avec son pseudonyme.
- Consulter ses parties publiques.
- Analyser automatiquement ses parties.
- Examiner chaque coup individuellement.
- Connaître la qualité de chaque coup.
- Comprendre pourquoi un coup est bon ou mauvais.
- Voir les meilleures variantes proposées par Stockfish.
- Comprendre les erreurs stratégiques et tactiques.
- Consulter les statistiques de ses parties.
- Identifier ses erreurs récurrentes.
- Étudier ses ouvertures.
- Revoir ses parties directement sur un échiquier interactif.
- Analyser une position personnalisée.
- Comparer plusieurs variantes.

L'application doit donner l'impression d'utiliser un véritable logiciel d'analyse d'échecs haut de gamme.

Toutes les fonctionnalités annoncées doivent réellement fonctionner.

# 2. IDENTITÉ VISUELLE ET DESIGN

Le design est une priorité absolue.

Je veux une interface inspirée des conventions visuelles des plateformes professionnelles d'échecs, notamment Chess.com, sans reproduire exactement leur interface propriétaire, leurs éléments distinctifs ou leur identité graphique.

Créer une identité visuelle originale, mais immédiatement reconnaissable comme celle d'un logiciel professionnel d'analyse d'échecs.

## Palette graphique

Utiliser une palette cohérente :

- Vert foncé : #769656
- Vert clair : #BACA44
- Vert très clair : #E8F0D8
- Rouge erreur : #CA3431
- Orange imprécision : #E5A33B
- Jaune avertissement : #E9D65C
- Bleu information : #4682C4
- Fond principal : #17191C
- Fond secondaire : #22252A
- Fond des panneaux : #292D33
- Bordures : #383D45
- Texte principal : #F3F4F6
- Texte secondaire : #A5ABB4

Les couleurs doivent être utilisées intelligemment et toujours conserver un contraste lisible.

Prévoir :
- Un thème sombre complet.
- Un thème clair complet.
- Une adaptation automatique au système.
- Des transitions discrètes.
- Des animations fluides.
- Des états de survol.
- Des états de sélection.
- Des indicateurs visuels clairs.

## Typographie

Utiliser une typographie moderne et lisible.

Les évaluations numériques, les coordonnées, les variantes et les statistiques doivent être particulièrement faciles à lire.

## Interface générale

Créer une interface avec :

- Une barre de navigation supérieure.
- Une navigation latérale.
- Une zone centrale de travail.
- Des panneaux secondaires.
- Des cartes statistiques.
- Des graphiques.
- Des menus contextuels.
- Des fenêtres modales.
- Des notifications élégantes.

L'interface doit être responsive et parfaitement exploitable sur ordinateur, tablette et mobile.

# 3. ÉCHIQUIER INTERACTIF

L'échiquier est le cœur de l'application.

Il doit être extrêmement bien réalisé.

Utiliser une bibliothèque fiable comme Chessground ou une solution équivalente.

Fonctionnalités obligatoires :

- Déplacement des pièces à la souris.
- Déplacement tactile.
- Glisser-déposer.
- Déplacement par clic.
- Orientation blanche.
- Orientation noire.
- Inversion de l'échiquier.
- Coordonnées alphanumériques.
- Mise en évidence du dernier coup.
- Affichage des coups légaux.
- Mise en évidence des cases sélectionnées.
- Affichage des prises.
- Promotion des pions.
- Roque.
- En passant.
- Détection des positions illégales.
- Historique des positions.
- Navigation dans la partie.
- Affichage des flèches sur l'échiquier.
- Affichage de plusieurs flèches simultanément.
- Annotation des cases.
- Affichage des variantes.
- Chargement d'une position FEN.

Les flèches doivent permettre de représenter les meilleurs coups suggérés par le moteur.

Les couleurs des flèches doivent pouvoir représenter différents niveaux de priorité.

Prévoir un mode plein écran.

# 4. MOTEUR D'ANALYSE STOCKFISH

C'est l'une des parties les plus importantes du projet.

Intégrer la dernière version stable officiellement disponible de Stockfish au moment du développement.

Ne pas utiliser un ancien moteur simplement parce qu'il est plus facile à intégrer.

Rechercher la dernière version stable officielle et utiliser la distribution adaptée à l'environnement.

Utiliser Stockfish en WebAssembly lorsque cela est pertinent, avec prise en charge du multithreading si le navigateur et les ressources le permettent.

Prévoir également une architecture permettant d'utiliser un moteur côté serveur si cela devient nécessaire.

Respecter la licence GPLv3 de Stockfish et toutes les obligations applicables à la redistribution du moteur.

## Paramètres du moteur

Permettre de régler :

- La profondeur d'analyse.
- Le temps d'analyse.
- Le nombre de variantes principales (MultiPV).
- Le nombre de threads.
- Le Hash.
- Le mode d'analyse.
- L'analyse automatique.
- L'analyse manuelle.
- L'analyse de la position actuelle.
- L'analyse complète d'une partie.

Afficher les informations du moteur en direct :

- Profondeur actuelle.
- Profondeur sélective.
- Nombre de nœuds.
- Nœuds par seconde.
- Temps écoulé.
- Évaluation.
- Variante principale.
- Plusieurs variantes alternatives.

Toutes les données affichées doivent provenir réellement du moteur.

## Évaluation

Afficher l'évaluation sous forme de score en centipions.

Exemples :

+1.25 : avantage blanc.

-0.85 : avantage noir.

0.00 : position équilibrée.

Gérer correctement les évaluations de mat.

Exemples :

M3 : mat en 3 pour le camp concerné.

-M5 : mat en 5 pour l'autre camp.

Prévoir une barre d'évaluation verticale à côté de l'échiquier.

Cette barre doit évoluer en fonction de la position actuelle dans la partie.

Elle doit montrer clairement :

- L'avantage des blancs.
- L'avantage des noirs.
- L'équilibre.
- Les changements importants d'évaluation.

Prévoir des animations très légères lors des changements.

# 5. ANALYSE AUTOMATIQUE DES COUPS

Cette fonctionnalité doit être extrêmement complète.

Analyser chaque coup joué dans la partie.

Pour chaque coup, récupérer :

1. L'évaluation avant le coup.
2. L'évaluation après le coup.
3. La meilleure variante disponible avant le coup.
4. Le meilleur coup recommandé.
5. Le coup effectivement joué.
6. La perte d'évaluation.
7. La profondeur d'analyse.
8. Le nombre de nœuds utilisés.
9. Les variantes alternatives.
10. Les éventuels motifs tactiques.

Calculer la perte d'évaluation de manière cohérente, en tenant compte du changement de camp à chaque demi-coup et des positions de mat.

Ne pas simplement soustraire deux évaluations sans normaliser leur point de vue.

## Classification des coups

Créer un système de notation des coups inspiré des conventions des outils professionnels.

Les catégories doivent être :

| Catégorie | Couleur |
|---|---|
| Meilleur coup | Vert foncé |
| Excellent coup | Vert |
| Très bon coup | Vert clair |
| Bon coup | Vert pâle |
| Théorie / coup préparé | Bleu |
| Imprécision | Jaune |
| Erreur | Orange |
| Grosse erreur | Rouge |
| Coup unique | Violet |
| Coup brillant | Turquoise |
| Coup forcé | Gris clair |

Important :

Ne pas attribuer arbitrairement ces catégories.

Créer un algorithme de classification basé sur la perte d'évaluation, la nature de la position, les meilleurs coups disponibles et les changements tactiques.

Les seuils doivent être configurables et documentés.

Les catégories de coup brillant, de coup unique ou de coup préparé ne doivent jamais être attribuées simplement à partir d'une faible perte de centipions.

Elles doivent utiliser des critères supplémentaires vérifiables.

Les évaluations doivent être calculées à partir des résultats de Stockfish, sans prétendre reproduire exactement les algorithmes propriétaires de Chess.com.

# 6. EXPLICATION INTELLIGENTE DE CHAQUE COUP

C'est une fonctionnalité fondamentale.

Je veux que chaque coup puisse être expliqué de manière pédagogique.

Lorsqu'on sélectionne un coup, ouvrir un panneau contenant une véritable explication.

Exemple de structure :

**Coup joué : Cf3**

< Meilleur coup : Cc3 >

**Évaluation : +0.45**

**Notation : Bon coup**

**Pourquoi ce coup ?**

- Développe une pièce.
- Contrôle les cases centrales.
- Prépare le roque.
- Améliore la coordination des pièces.

**Points positifs :**

- Développement naturel.
- Amélioration de la position.
- Contribution au contrôle du centre.

**Points négatifs :**

- Une autre case de développement était légèrement plus précise.
- Le coup ne crée pas de menace immédiate.

**Meilleure alternative :**

Afficher le meilleur coup de Stockfish.

**Variante principale :**

Afficher la suite de coups calculée par le moteur.

**Conséquence stratégique :**

Expliquer comment la position évolue.

Cet exemple est uniquement illustratif : toutes les explications doivent être générées à partir de la position réellement analysée.

## Types d'explications à détecter

Développer une reconnaissance des motifs suivants :

- Développement.
- Contrôle du centre.
- Sécurité du roi.
- Roi exposé.
- Pièce non protégée.
- Pièce en prise.
- Fourchette.
- Clouage.
- Enfilade.
- Attaque double.
- Attaque à la découverte.
- Échec intermédiaire.
- Déviation.
- Surcharge.
- Attraction.
- Sacrifice.
- Combinaison tactique.
- Menace de mat.
- Mat forcé.
- Faiblesse de cases.
- Faiblesse de pions.
- Pion isolé.
- Pion arriéré.
- Pions doublés.
- Colonne ouverte.
- Colonne semi-ouverte.
- Avantage matériel.
- Avantage positionnel.
- Initiative.
- Activité des pièces.
- Mauvaise structure de pions.
- Mauvais échange.
- Mauvaise coordination.
- Opposition en finale.
- Cases faibles.
- Pièces passives.

Les explications doivent être compréhensibles pour un joueur débutant, tout en étant suffisamment précises pour intéresser un joueur expérimenté.

Ne jamais inventer une menace ou un motif tactique.

Lorsqu'une explication ne peut pas être déterminée avec suffisamment de certitude, afficher une explication factuelle plus prudente.

# 7. INTERFACE D'ANALYSE DE PARTIE

Créer une page d'analyse extrêmement complète.

Organisation recommandée :

## Zone centrale

- Échiquier.
- Barre d'évaluation.
- Commandes de navigation.
- Affichage du coup actuel.
- Flèches de variantes.

## Panneau de droite

- Liste des coups.
- Notation de chaque coup.
- Meilleures variantes.
- Explications.
- Informations du moteur.

## Panneau inférieur

- Graphique d'évaluation.
- Statistiques.
- Précision des joueurs.
- Résumé de la partie.

## Navigation dans les coups

Ajouter :

- Premier coup.
- Coup précédent.
- Coup suivant.
- Dernier coup.
- Lecture automatique.
- Pause.
- Navigation clavier.
- Navigation avec les flèches directionnelles.

La sélection d'un coup doit instantanément actualiser l'échiquier, l'évaluation et les explications correspondantes.

# 8. IMPORTATION CHESS.COM

Créer un véritable système d'importation des parties Chess.com.

L'utilisateur doit pouvoir entrer un pseudonyme.

Exemple :

Pseudo : Hikaru

L'application doit récupérer les parties publiques accessibles via les interfaces officielles de Chess.com.

Utiliser notamment les API publiques et les archives mensuelles de parties disponibles lorsque cela est autorisé.

Fonctionnalités :

- Recherche par pseudonyme.
- Vérification de l'existence du profil.
- Récupération des informations publiques.
- Récupération des archives mensuelles.
- Sélection d'un mois.
- Importation des parties.
- Filtrage par cadence.
- Filtrage par résultat.
- Filtrage par couleur.
- Filtrage par date.
- Recherche dans l'historique.
- Importation de parties individuelles.
- Importation de plusieurs parties.
- Analyse en lot.

Afficher les informations suivantes :

- Pseudonyme.
- Classement public lorsqu'il est disponible.
- Date de la partie.
- Cadence.
- Couleur.
- Adversaire.
- Résultat.
- Ouverture.
- Durée si disponible.

Respecter les limites des API et les conditions d'utilisation de Chess.com.

Ne pas récupérer de mots de passe, de cookies ou de sessions privées.

Ne pas contourner les protections techniques.

# 9. IMPORTATION LICHESS

Intégrer également Lichess.

Utiliser ses API officielles.

Permettre :

- Recherche par pseudonyme.
- Importation des parties publiques.
- Récupération de l'historique disponible.
- Filtrage par cadence.
- Filtrage par résultat.
- Filtrage par adversaire.
- Importation au format PGN.
- Récupération des métadonnées disponibles.
- Analyse en lot.

Prévoir une gestion propre des erreurs API, des limitations de débit et des imports interrompus.

# 10. IMPORTATION PGN ET FEN

Créer un système universel d'importation.

Formats :

- PGN.
- FEN.
- Copie de texte PGN.
- Fichier PGN.
- Plusieurs parties dans un même fichier.

Utiliser une bibliothèque fiable comme chess.js pour gérer les règles, les positions et la notation SAN.

Prévoir une validation des fichiers.

Détecter :

- PGN invalide.
- Coups illégaux.
- Métadonnées manquantes.
- Partie incomplète.
- Position invalide.

Permettre également d'exporter une partie analysée au format PGN avec ses annotations.

# 11. PROFILS JOUEURS

Créer une véritable page de profil.

Lorsqu'un utilisateur recherche un pseudonyme, afficher :

- Pseudonyme.
- Plateforme.
- Informations publiques disponibles.
- Parties récentes.
- Historique des parties.
- Statistiques.
- Répartition des couleurs.
- Répartition des cadences.
- Résultats.
- Ouvertures jouées.
- Évolution des performances disponibles.

Créer un tableau des parties avec possibilité de trier et filtrer.

Ne pas inventer de statistiques lorsque les données ne sont pas disponibles.

# 12. STATISTIQUES APPROFONDIES

Créer un véritable tableau de bord statistique.

Pour chaque joueur :

- Nombre de parties analysées.
- Nombre de victoires.
- Nombre de défaites.
- Nombre de nulles.
- Taux de victoire.
- Répartition des résultats avec les blancs.
- Répartition des résultats avec les noirs.
- Précision moyenne.
- Nombre d'imprécisions.
- Nombre d'erreurs.
- Nombre de grosses erreurs.
- Nombre de coups brillants détectés.
- Nombre de meilleurs coups.
- Évaluation moyenne des parties.

Créer des graphiques :

- Évolution des performances.
- Précision dans le temps.
- Erreurs par partie.
- Répartition des catégories de coups.
- Performances avec les blancs.
- Performances avec les noirs.
- Résultats par cadence.
- Résultats par ouverture.

Toutes les statistiques doivent être calculées à partir des données réelles.

## Précision des joueurs

Développer une métrique de précision cohérente.

Documenter son calcul.

Ne pas prétendre que cette métrique est identique à celle de Chess.com.

# 13. ANALYSE DES OUVERTURES

Identifier les ouvertures automatiquement.

Utiliser les données de l'ECO et les noms d'ouvertures lorsque disponibles.

Créer une page dédiée contenant :

- Nom de l'ouverture.
- Code ECO.
- Coups d'ouverture.
- Nombre de parties.
- Taux de victoire.
- Taux de nulles.
- Taux de défaite.
- Évaluation moyenne.
- Erreurs typiques.
- Coups théoriques.
- Premier coup sortant de la théorie lorsqu'il est déterminable.

Créer une bibliothèque d'ouvertures consultable.

# 14. MODE D'ANALYSE D'UNE POSITION

Ajouter un mode permettant d'analyser une position indépendante.

L'utilisateur peut :

- Déplacer librement les pièces.
- Construire une position.
- Charger un FEN.
- Choisir le trait.
- Lancer Stockfish.
- Obtenir les meilleurs coups.
- Voir plusieurs variantes.
- Comparer les coups.
- Explorer les lignes.

Ajouter une fonction permettant de jouer contre le moteur, si possible.

# 15. SYSTÈME DE VARIANTES

Créer un système permettant de visualiser et d'explorer plusieurs variantes.

Pour chaque variante :

- Liste des coups.
- Évaluation.
- Profondeur.
- Premier coup recommandé.
- Description.
- Affichage sur l'échiquier.

Cliquer sur un coup d'une variante doit permettre de visualiser cette position.

Ne pas mélanger les variantes explorées avec la partie originale.

Prévoir un arbre de variantes et une navigation intuitive.

# 16. EXPÉRIENCE UTILISATEUR

L'application doit être agréable à utiliser.

Créer :

- Une page d'accueil.
- Un tableau de bord.
- Une page de recherche de joueurs.
- Une page d'importation.
- Une page d'analyse.
- Une page de statistiques.
- Une page d'ouvertures.
- Une page de paramètres.

Ajouter des animations discrètes et professionnelles.

Prévoir des indicateurs de chargement.

Afficher la progression réelle de l'analyse.

Ne jamais laisser l'utilisateur face à un écran vide sans explication.

Gérer les erreurs proprement.

# 17. ARCHITECTURE TECHNIQUE

Choisir une architecture moderne, robuste et maintenable.

Stack recommandée :

Frontend :
- React.
- TypeScript.
- Next.js.
- Tailwind CSS.
- shadcn/ui.
- Lucide Icons.

Échiquier :
- Chessground ou équivalent.
- chess.js.

Moteur :
- Stockfish officiel.
- WebAssembly.
- UCI.

Graphiques :
- Recharts ou équivalent.

Backend :
- Node.js.
- API REST.
- TypeScript.

Base de données :
- PostgreSQL.
- Prisma.

Authentification :
- Système sécurisé facultatif si un compte utilisateur est nécessaire.

Validation :
- Zod.

Gestion des données :
- TanStack Query.

Organiser le projet avec une séparation claire entre :

- Interface.
- Logique métier.
- Moteur d'analyse.
- Importation.
- API.
- Base de données.
- Statistiques.
- Classification des coups.

Ne pas mélanger toute la logique dans un seul composant React.

# 18. PERFORMANCE

L'application doit rester fluide.

Optimiser :

- Les analyses longues.
- Le chargement des parties.
- Les imports multiples.
- Les calculs statistiques.
- L'affichage de milliers de coups.
- Les mises à jour de l'échiquier.
- Les communications avec Stockfish.

Utiliser des Web Workers pour éviter de bloquer l'interface.

Prévoir un système de cache des analyses.

Une position déjà analysée avec des paramètres compatibles ne devrait pas être recalculée inutilement.

Prévoir une gestion propre de l'annulation d'une analyse.

# 19. FIABILITÉ ET SÉCURITÉ

Respecter les règles officielles des plateformes.

Utiliser les API publiques et les exports autorisés.

Ne pas contourner les systèmes anti-bot ou les mécanismes de connexion.

Ne pas collecter de données privées.

Ne jamais stocker de mots de passe Chess.com ou Lichess.

Protéger les éventuels comptes de l'application.

Valider les données reçues.

Protéger les routes backend.

Éviter les injections.

Limiter les requêtes.

Gérer les erreurs réseau.

Ne jamais présenter une donnée fictive comme une donnée réelle.

# 20. TESTS

Créer des tests automatisés.

Tester :

- Les règles d'échecs.
- Les coups légaux.
- Les promotions.
- Les roques.
- Les évaluations.
- Les changements de point de vue du moteur.
- Les positions de mat.
- Les imports PGN.
- Les imports FEN.
- Les API.
- La classification des coups.
- Les statistiques.
- La navigation.
- Les erreurs.

Ajouter des tests de bout en bout pour les parcours essentiels.

Vérifier que l'analyse d'une partie complète fonctionne réellement.

# 21. DÉTAILS VISUELS SUPPLÉMENTAIRES

Je veux un niveau de finition particulièrement élevé.

Créer des composants dédiés pour :

- Les cases de l'échiquier.
- Les pièces.
- La barre d'évaluation.
- Les coups.
- Les catégories de coups.
- Les variantes.
- Les statistiques.
- Les graphiques.
- Les panneaux d'analyse.
- Les boutons de navigation.
- Les menus.
- Les fenêtres modales.

Les catégories de coups doivent être reconnaissables instantanément.

La notation doit apparaître directement à côté de chaque coup.

Exemple :

1. e4      ✓
1... c5    ✓
2. Cf3     ✓
2... d6    !
3. d4      !!

Utiliser la notation française pour les pièces lorsque l'utilisateur choisit le français :

R = Roi
D = Dame
T = Tour
F = Fou
C = Cavalier

Conserver la possibilité d'utiliser la notation internationale.

# 22. FONCTIONNALITÉS BONUS

Si les fonctionnalités principales sont parfaitement opérationnelles, développer :

- Comparaison de deux parties.
- Comparaison de plusieurs joueurs.
- Analyse simultanée de plusieurs parties.
- Détection des erreurs récurrentes.
- Rapport de progression.
- Rapport d'entraînement.
- Répertoire d'ouvertures personnel.
- Positions favorites.
- Historique des analyses.
- Export PDF des rapports.
- Export PGN annoté.
- Mode entraînement.
- Quiz à partir des erreurs de la partie.
- Détection des moments critiques.
- Comparaison entre plusieurs profondeurs Stockfish.
- Analyse des finales.
- Recherche de positions similaires.

# 23. ORGANISATION DU DÉVELOPPEMENT

Ne commence pas par construire une énorme interface superficielle.

Procède méthodiquement.

ÉTAPE 1 : Examiner l'environnement de développement et les fichiers existants.

ÉTAPE 2 : Définir l'architecture complète du projet.

ÉTAPE 3 : Installer et configurer les dépendances.

ÉTAPE 4 : Intégrer correctement Stockfish.

ÉTAPE 5 : Développer et tester le système d'analyse.

ÉTAPE 6 : Développer l'échiquier interactif.

ÉTAPE 7 : Développer l'importation PGN et FEN.

ÉTAPE 8 : Développer les connexions Chess.com et Lichess.

ÉTAPE 9 : Développer la classification des coups.

ÉTAPE 10 : Développer les explications pédagogiques.

ÉTAPE 11 : Développer les statistiques et les profils.

ÉTAPE 12 : Construire l'interface complète.

ÉTAPE 13 : Ajouter les fonctionnalités supplémentaires.

ÉTAPE 14 : Effectuer des tests approfondis.

ÉTAPE 15 : Corriger les bugs et optimiser l'application.

À chaque étape, vérifier que les fonctionnalités développées fonctionnent.

Ne pas simplement écrire du code sans le tester.

# 24. EXIGENCES ABSOLUES

Voici les règles les plus importantes :

1. Aucune fonctionnalité fictive.
2. Aucun bouton décoratif sans action.
3. Aucun graphique rempli avec des données inventées.
4. Aucun faux résultat Stockfish.
5. Aucun système d'analyse simulé.
6. Aucun coup classé sans calcul cohérent.
7. Aucun import prétendument réussi sans récupération réelle des données.
8. Aucun écran incomplet présenté comme terminé.
9. Aucun code inutilement dupliqué.
10. Aucun contournement des API ou des protections des plateformes.

Si une fonctionnalité ne peut pas être développée immédiatement, expliquer clairement pourquoi et proposer une implémentation réaliste.

# 25. RÉSULTAT FINAL ATTENDU

Je veux obtenir une véritable application web d'analyse d'échecs professionnelle.

L'utilisateur doit pouvoir ouvrir le site, rechercher son pseudonyme Chess.com ou Lichess, importer ses parties, sélectionner une partie, lancer l'analyse Stockfish et examiner chaque coup sur un échiquier interactif.

Il doit pouvoir comprendre précisément :

- Pourquoi son coup est bon.
- Pourquoi son coup est mauvais.
- Quel était le meilleur coup.
- Quelle erreur stratégique a été commise.
- Quelle combinaison tactique était disponible.
- Comment son adversaire pouvait répondre.
- Comment la position évolue.
- Comment améliorer son jeu.

L'application doit être visuellement exceptionnelle, extrêmement complète et techniquement fiable.

**PRIORITÉ ABSOLUE : la qualité réelle du moteur d'analyse, la précision des évaluations, la pertinence des explications et la qualité de l'expérience utilisateur.**

Je préfère une application avec dix fonctionnalités parfaitement réalisées plutôt qu'une application avec cinquante fonctionnalités qui ne fonctionnent pas.

Ne t'arrête pas après avoir créé une maquette.

Développe réellement le projet, lance-le, teste-le, corrige les problèmes et vérifie les parcours essentiels.

Commence maintenant par examiner l'environnement et construire ce projet méthodiquement jusqu'à obtenir une application réellement fonctionnelle.