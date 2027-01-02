# Plan : intégration GitHub

État au 2 janvier 2027 : la PR 1 (connexion) est fusionnée, la PR 2 (liens et états) est développée. L'essai avec un vrai compte GitHub reste à faire.

## 1. Résultat attendu

Une PR dont le titre ou la branche contient `ALP-12` :

1. ajoute son lien sur l'élément de travail `ALP-12` ;
2. change l'état de cet élément selon une correspondance réglée par projet ;
3. laisse une trace dans l'activité, au nom d'un compte « GitHub ».

Tout va dans un seul sens, de GitHub vers Spacecraft. Spacecraft n'écrit rien dans GitHub.

### Hors de ce plan

- Synchronisation des issues et des commentaires (lot suivant, section 9).
- Connexion du compte GitHub personnel : elle ne sert qu'à attribuer des commentaires, donc avec la synchronisation.
- Slack, GitLab, Sentry et GitHub Enterprise.
- Onglet « Connectors » et bouton « Build your own » des captures.

## 2. Règles de fonctionnement

### Correspondance des états

Une ligne par projet et par événement. Un événement sans état choisi ne change rien.

| Événement             | Action GitHub (`pull_request`)              |
| --------------------- | ------------------------------------------- |
| PR en brouillon       | `opened` avec `draft`, `converted_to_draft` |
| PR ouverte            | `opened`, `reopened`, `ready_for_review`    |
| Relecture demandée    | `review_requested`                          |
| PR fusionnée          | `closed` avec `merged`                      |
| PR fermée sans fusion | `closed` sans `merged`                      |

`edited` et `synchronize` mettent à jour les liens, jamais l'état.

### Choix proposés

| Sujet                                   | Choix                                                                    | Pourquoi                                                        |
| --------------------------------------- | ------------------------------------------------------------------------ | --------------------------------------------------------------- |
| Où chercher l'identifiant               | Titre et branche : lien et état. Description : lien seulement            | Une description cite souvent d'autres éléments sans les traiter |
| Plusieurs PR pour un élément            | « Fusionnée » ne s'applique que si aucune autre PR liée n'est ouverte    | Évite de terminer un élément trop tôt                           |
| Élément archivé, brouillon ou en triage | Ignoré                                                                   | Même règle que l'API publique (`Issue.issue_objects`)           |
| Élément annulé                          | Lien ajouté, état inchangé                                               | Une PR ne doit pas ressusciter un élément annulé                |
| Identifiant retiré du titre             | Le lien reste                                                            | Un lien se retire à la main, sans surprise                      |
| Une installation GitHub                 | Un seul espace de travail                                                | Évite qu'une PR modifie deux espaces                            |
| PR venant d'un fork                     | Ignorée, sauf si GitHub indique un propriétaire, membre ou collaborateur | Le dépôt est public : n'importe qui peut y ouvrir une PR        |
| Lien retiré à la main                   | La PR ne touche plus cet élément, et ne compte plus comme ouverte        | La décision prise à la main est respectée                       |
| PR citée seulement dans la description  | Ne retient pas « Fusionnée »                                             | Elle ne change pas l'état, donc elle ne doit pas le bloquer     |

Limite connue : si une PR est fusionnée pendant qu'une autre, liée au même élément, est encore ouverte, l'élément attend. Fermer ensuite la seconde sans la fusionner ne le passe pas à « Fusionnée ».

GitHub présente un membre **privé** de l'organisation comme un simple contributeur. Sa PR venant d'un fork est donc ignorée. Une branche du dépôt lui-même n'a pas cette limite.

## 3. Ce qu'on réutilise

| Besoin                                       | Existant                                                                            |
| -------------------------------------------- | ----------------------------------------------------------------------------------- |
| Connexion d'un espace à un service           | `Integration`, `WorkspaceIntegration` (tables vides, à corriger, voir section 5)    |
| Lien visible sur l'élément                   | `IssueLink`                                                                         |
| Historique, notifications, webhooks sortants | `issue_activity`, `model_activity`                                                  |
| Secrets de l'instance                        | `InstanceConfiguration`, `encrypt_data` / `decrypt_data`, `get_configuration_value` |
| Compte « GitHub »                            | `User.is_bot`, sur le modèle de `workspace_seed_task.py`                            |
| Écran d'administration                       | `oauth-provider-form.tsx`, `use-oauth-provider-config-form.ts`                      |
| Écran des paramètres                         | Page Webhooks (droits, chargement, état vide), `SettingsHeading`, `ProjectSelect`   |

Deux choses ne sont pas reprises :

- **L'ancien code** (`a852e3cc5`, `588f4f8cd`) : il ne recevait aucun événement GitHub. À consulter, pas à restaurer.
- **L'application OAuth de connexion** : ses droits et son usage sont différents. La GitHub App a ses propres identifiants.

## 4. Architecture

```text
GitHub ──> POST /api/integrations/github/webhook/
             signature, doublon, mise en file, réponse 202
                        │
                        v
           tâche Celery ──> connecteur GitHub : traduit l'événement
                        │
                        v
           service des PR ──> liens, état, activité
```

Nouveau paquet `apps/api/plane/integrations/`. Les modèles restent dans `plane/db/models/integration/`.

| Fichier                          | Seule responsabilité                                                                                            |
| -------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| `provider.py`                    | Contrat commun : configuration, départ et retour de connexion. Aussi la lecture et la traduction des événements |
| `registry.py`                    | Associe `"github"` à son connecteur                                                                             |
| `github/provider.py`             | Applique le contrat pour GitHub                                                                                 |
| `github/client.py`               | Appels à l'API GitHub (autorisation, installations)                                                             |
| `services/connections.py`        | Relie un compte à un espace et crée le compte « GitHub »                                                        |
| `services/pending_connection.py` | Garde en session la connexion en cours, avec son `state` à usage unique                                         |
| `events.py`                      | Événements internes, communs à tous les services                                                                |
| `github/events.py`               | Traduit la requête GitHub en événement interne                                                                  |
| `services/references.py`         | Trouve les éléments cités dans un texte                                                                         |
| `services/pull_requests.py`      | Applique les règles de la section 2                                                                             |
| `services/work_items.py`         | Change un état ou ajoute un lien, avec l'activité                                                               |
| `services/state_mappings.py`     | Lit et enregistre les correspondances d'un projet                                                               |
| `services/deliveries.py`         | Enregistre les livraisons et écarte les doublons                                                                |

GitLab ajoutera un dossier et une ligne au registre : les services, les routes et l'écran de liste ne changent pas.

`services/work_items.py` est nécessaire car cette logique se trouve aujourd'hui dans les vues, liée à la requête HTTP. Les vues existantes ne sont pas modifiées dans ce lot.

## 5. Données

Une migration, produite par `makemigrations`, avec son lockfile.

**`WorkspaceIntegration` (modifié)**

- `external_id` : numéro de l'installation GitHub, unique par service parmi les lignes actives.
- Un compte GitHub n'est relié qu'à un seul espace.
- `api_token` devient facultatif : rien ici n'appelle notre API avec un jeton.
- L'unicité `(workspace, integration)` doit ignorer les lignes supprimées. Aujourd'hui, **se reconnecter après une déconnexion échouerait**, car la suppression est logique.

**Nouveaux modèles**

| Modèle                    | Contenu                                                             | Unicité                              |
| ------------------------- | ------------------------------------------------------------------- | ------------------------------------ |
| `PullRequestStateMapping` | connexion, projet, événement, état                                  | connexion + projet + événement       |
| `PullRequestLink`         | connexion, dépôt, numéro, élément, `IssueLink`, statut, date GitHub | connexion + dépôt + numéro + élément |
| `IntegrationDelivery`     | service, numéro de livraison, événement, résultat, erreur           | service + numéro de livraison        |

`IntegrationDelivery` ne garde pas le contenu des requêtes : en cas d'échec, seul le type de l'erreur est noté. Il est purgé chaque nuit après 14 jours (`INTEGRATION_DELIVERY_RETENTION_DAYS`). Cette durée doit rester supérieure à 3 jours, le délai pendant lequel GitHub permet de renvoyer un événement.

Déconnecter supprime les correspondances. Les liens déjà ajoutés aux éléments restent.

Les tables `Github*Sync` restent en place pour la synchronisation des issues. `SlackProjectSync` n'est pas touchée.

## 6. Sécurité

- **Signature** : `X-Hub-Signature-256` vérifiée sur le corps brut, avant toute lecture, par comparaison à temps constant. Sans secret configuré, tout est refusé.
- **Rejeu** : `X-GitHub-Delivery` enregistré. Une livraison réussie n'est jamais rejouée ; une livraison en échec peut l'être.
- **Ordre** : un événement plus ancien que le dernier traité (`updated_at` de la PR) est ignoré. À la même seconde, l'ordre est brouillon, ouverte, relecture demandée, puis fusionnée ou fermée. `edited` et `synchronize` ne font pas avancer cette date.
- **Connexion** : GitHub prévient que l'`installation_id` reçu au retour peut être falsifié. Le parcours est donc :
  1. autorisation OAuth, avec PKCE et un `state` à usage unique, lié à la session et à l'espace ;
  2. lecture de `GET /user/installations` : s'il n'y a qu'une installation, elle est reliée tout de suite ;
  3. sinon, passage par la page d'installation de GitHub, qui renvoie un `installation_id`, non fiable à ce stade ;
  4. nouvelle autorisation, puis vérification que cet `installation_id` figure dans la liste de l'étape 2 ;
  5. enregistrement, puis abandon du jeton personnel, jamais stocké.
- **Pas de clé privée** : lire les installations et recevoir les événements n'en demande pas. Elle viendra avec la synchronisation des issues, qui écrira sur GitHub.
- **Limite connue** : cette vérification prouve l'accès à l'installation, pas le rôle d'administrateur GitHub. C'est acceptable si l'app est limitée à `kapsule-io` et l'action réservée aux administrateurs de l'espace.
- **Cloisonnement** : projets, états et éléments sont toujours cherchés dans l'espace lié à l'installation. Un état doit appartenir au projet choisi.
- **Droits** : connexion, correspondance et déconnexion réservées aux administrateurs de l'espace. Un administrateur ne voit et ne règle que les projets dont il est membre, pour que les projets secrets le restent.
- **Secrets** : `decrypt_data` renvoie une chaîne vide en cas d'échec. Une clé vide doit donner une erreur claire, pas une signature calculée avec un secret vide.
- **Limite de débit** : la limite par défaut des requêtes anonymes (30 par minute) bloquerait GitHub. La route a sa propre limite.

## 7. Routes et écrans

| Route                                                                    | Usage                                                    |
| ------------------------------------------------------------------------ | -------------------------------------------------------- |
| `GET /api/workspaces/<slug>/integrations/`                               | Services disponibles et connectés                        |
| `POST /api/workspaces/<slug>/integrations/<provider>/`                   | Donne l'adresse GitHub où aller                          |
| `DELETE /api/workspaces/<slug>/integrations/<provider>/`                 | Déconnecte                                               |
| `GET .../integrations/<provider>/state-mappings/`                        | Correspondances, par projet                              |
| `PUT`, `DELETE .../integrations/<provider>/state-mappings/<project_id>/` | Remplace ou supprime toute la correspondance d'un projet |
| `GET /api/integrations/<provider>/callback/`                             | Tous les retours de GitHub                               |
| `POST /api/integrations/<provider>/webhook/`                             | Événements                                               |

Le proxy envoie déjà `/api/*` à l'API : aucun changement.

**Paramètres de l'espace** : nouvelle catégorie « Connexions » avec « Intégrations ».

- Liste : une carte par service **réellement disponible**. Pas de carte pour Slack ou GitLab avant leur développement.
- Détail GitHub : organisation connectée, bouton Déconnecter, tableau des correspondances, fenêtre d'ajout.
- Déconnecter oublie le compte dans Spacecraft. L'app reste installée sur GitHub : la fenêtre le dit, et c'est là-bas qu'on la retire.
- Si la GitHub App n'est pas configurée, la carte l'indique au lieu de proposer un bouton qui échoue.

**Administration** : formulaire des identifiants de la GitHub App. Nom, identifiant client, secret client et secret de webhook (chiffrés). Les quatre sont nécessaires pour que l'intégration soit considérée comme configurée. `GITHUB_APP_NAME`, déjà lu par `license/api/views/instance.py` mais déclaré nulle part, est enfin défini.

Textes traduits dans les 23 langues, dans le fichier `integration.json` existant.

## 8. Découpage

### PR 1 : socle et connexion

Migration, contrat et registre, client GitHub, configuration, connexion et déconnexion, écrans de liste et de détail.

**Terminé quand** un administrateur peut connecter `kapsule-io`, se déconnecter et se reconnecter, et quand un `installation_id` falsifié est refusé.

### PR 2 : liens et états des PR

Réception des événements, recherche des identifiants, liens, correspondances, journal des livraisons et sa purge. Une désinstallation faite côté GitHub (`installation`) désactive la connexion.

**Terminé quand** une PR de test ouverte puis fusionnée déplace son élément et affiche une seule fois son lien, même si GitHub renvoie l'événement.

### Tests

- Signature absente, fausse, secret vide.
- Livraison en double, événements dans le désordre, deux PR pour un élément.
- Identifiant d'un autre espace, projet sans correspondance, état supprimé.
- Identifiants en minuscules dans une branche, et identifiants de projet non latins : les caractères autorisés sont larges, donc la recherche part des projets de l'espace et non d'un motif `A-Z`.
- Droits : membre et invité refusés.
- `python manage.py send_github_event <espace> <action> --title "ALP-12 …"` envoie un événement signé à l'API locale, sans dépendre de GitHub.

## 9. Ensuite

1. **Issues et commentaires GitHub** : deux sens, donc protection contre les boucles, correspondance des comptes et droit d'écriture sur les issues. L'organisation devra approuver ce nouveau droit.
2. **Slack**, qui validera le contrat commun avec un service très différent.

## 10. À préparer côté GitHub

À faire par un propriétaire de l'organisation `kapsule-io`, avant la fin de la PR 1.

| Réglage de la GitHub App                           | Valeur                                                                                     |
| -------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| Installation                                       | « Only on this account »                                                                   |
| Droit                                              | Pull requests : lecture (Metadata est inclus)                                              |
| Événement                                          | Pull request                                                                               |
| Callback URL et Setup URL                          | `<adresse>/api/integrations/github/callback/`, la même dans les deux champs                |
| Webhook                                            | À activer : `<adresse>/api/integrations/github/webhook/`, avec un secret long et aléatoire |
| « Request user authorization during installation » | Décoché, sinon la Setup URL est désactivée                                                 |

Les identifiants se saisissent dans l'administration de Spacecraft. Ils ne doivent jamais aller dans le dépôt, qui est public.

**Adresse publique** : GitHub doit pouvoir joindre Spacecraft. La commande de rejeu suffit pour développer. L'essai réel demande une instance en ligne ou un tunnel, qui ferait passer les événements par un service tiers.

## 11. Risques

| Risque                                            | Réponse                                                                                                                         |
| ------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| Spacecraft est arrêté pendant un événement        | GitHub ne renvoie pas les échecs tout seul. Renvoi manuel depuis les réglages de l'app ; automatisation plus tard si nécessaire |
| GitHub attend une réponse en moins de 10 secondes | La route met en file et répond aussitôt                                                                                         |
| Tâches de fond lancées avec un ancien code        | Redémarrer les workers à chaque mise à jour                                                                                     |
| `SECRET_KEY` modifiée                             | Les secrets deviennent illisibles : message clair et nouvelle saisie                                                            |

## Sources GitHub

- [Setup URL](https://docs.github.com/en/apps/creating-github-apps/registering-a-github-app/about-the-setup-url)
- [Jeton utilisateur d'une GitHub App](https://docs.github.com/en/apps/creating-github-apps/authenticating-with-a-github-app/generating-a-user-access-token-for-a-github-app)
- [Vérification des webhooks](https://docs.github.com/en/webhooks/using-webhooks/validating-webhook-deliveries)
- [Bonnes pratiques des webhooks](https://docs.github.com/en/webhooks/using-webhooks/best-practices-for-using-webhooks)
- [Livraisons en échec](https://docs.github.com/en/webhooks/using-webhooks/handling-failed-webhook-deliveries)
