# Noclone

**Copiez-nous. Vous n'y arriverez pas.**

Noclone est une banque en ligne **imaginaire**, conçue pour lutter contre la fraude : chaque fonctionnalité est une réponse à une arnaque précise.

> Projet étudiant. Noclone n'est pas une véritable banque : le site ne travaille qu'avec des données de démonstration et ne vous demandera jamais de réelles informations bancaires.

Projet libre du cours **8WEB101 Conception et programmation de sites Web**, Université du Québec à Chicoutimi, automne 2026.

Site : [noclone-fawn.vercel.app](https://noclone-fawn.vercel.app)

## Présentation

La vidéo de présentation dure 10 minutes 39 secondes. On peut la [télécharger depuis GitHub](https://github.com/Cravilly-Olwen/noclone/releases/download/v1.0.0/noclone-video-10min.mp4), sans compte.

| Partie        | Début | Fin   |
| ------------- | ----- | ----- |
| Présentation  | 0:00  | 2:16  |
| Justification | 2:16  | 7:12  |
| Commits clés  | 7:12  | 10:33 |

Le dossier [docs/video](docs/video) explique comment on l'a produite.

## Fonctionnalités

**En place dans la version 1.0.0**

1. Connexion par passkey, sans mot de passe.
2. Virements à délai, confirmés par passkey, annulables, uniquement vers un ami checké. Payer une demande d'argent se confirme aussi avec la passkey, alors qu'annuler un virement ou refuser une demande se fait en un clic.
3. **Le Check** : deux amis se vérifient une fois en personne, en scannant mutuellement leur code Noclone. Ensuite, toute demande d'argent envoyée sur Instagram ou Snapchat sera signée par le téléphone de son auteur : un compte piraté ne pourra plus rien exiger.
4. Demandes d'argent signées par la passkey de leur auteur.
5. Cartes : blocage en un clic, déblocage avec la passkey.
6. "Un appel ?" : vérification des appels bancaires.
7. Ange gardien : un proche co-valide les virements inhabituels.
8. Code de récupération, pour remplacer des passkeys perdues.
9. [Démonstrateur de billet quantique](https://noclone-fawn.vercel.app/billet-quantique) : détection d'une contrefaçon.
10. Historique de chaque compte, ouvert depuis l'accueil : les opérations regroupées par jour, avec le solde après chacune, des filtres par période, par sens et par libellé, et les virements à venir. L'accueil montre aussi les cinq dernières opérations.
11. Coffres à retardement pour l'épargne : l'argent rangé dans un coffre n'en sort que par un retrait confirmé par passkey, qui s'ouvre après 3 jours. Le client est prévenu sur l'accueil dès la demande et peut l'annuler pendant tout ce délai.
12. Code de détresse. Sous la menace, le client tape un second code à la place de son code habituel. Un faux compte presque vide s'ouvre, ses opérations sensibles échouent avec un message banal, et l'accueil signale ensuite l'ouverture au vrai client.
13. Quittes, en version minimale. Deux amis checkés notent leurs dépenses, et chacune est validée par la passkey de la personne qui doit. On additionne les dettes dans les deux sens, et "Payer maintenant" ne règle que la différence, par un virement confirmé par passkey et encore annulable.

**Prévu, pas encore en place**

- **Quittes**, la suite : les dépenses validées se règlent d'elles-mêmes, sans virement à faire ni relance.
  - Les deux amis décident ensemble de la fréquence du Check : chaque semaine (par défaut), chaque jour, ou dès que le solde atteint le montant convenu.
  - À chaque date d'échéance, Noclone transfère la différence sans action des deux amis.
  - Les dettes restent dans une limite fixée lors du Check.
  - Seules les dettes de plus de 24 heures sont réglées, chacune pouvant être contestée dans ce délai.
  - Les amis situés à proximité sont détectés par Bluetooth (simulation lors de la démonstration).
- Journal d'accès : qui a vu votre dossier.

## Équipe

| Membre                 | GitHub                                                             | Rôle                                 |
| ---------------------- | ------------------------------------------------------------------ | ------------------------------------ |
| Gabriel Lessard        | [@gabless11](https://github.com/gabless11)                         | Coordination et documentation        |
| Adam Benahmed          | [@Benahmed-Adam](https://github.com/Benahmed-Adam)                 | Référent technique                   |
| Olwen Cravilly-Mitaine | [@Cravilly-Olwen](https://github.com/Cravilly-Olwen)               | Conception et expérience utilisateur |
| Jeremy Girard          | [@Jerem-ctrl](https://github.com/Jerem-ctrl)                       | Intégration et qualité               |

## Technologies

- [WebAuthn (passkeys)](https://www.w3.org/TR/webauthn/) : connexion, confirmation des opérations sensibles et signature des demandes d'argent entre amis, sans mot de passe (technologie explorée dans le cadre du projet)
- [API QRNG de l'ANU](https://quantumnumbers.anu.edu.au) : nombres aléatoires d'origine quantique pour le démonstrateur de billet quantique
- [Next.js](https://nextjs.org) et [Supabase](https://supabase.com), publiés sur [Vercel](https://vercel.com)

## Lancer le projet

Il faut [Node.js](https://nodejs.org) 24. On installe les dépendances puis on démarre le serveur de développement :

```bash
npm ci
npm run dev
```

Le site s'ouvre sur http://localhost:3000. Les valeurs publiques de Supabase sont déjà dans `.env`. Les clés secrètes vont dans un fichier `.env.local`, qui n'est jamais commité. C'est le cas de `ANU_QRNG_API_KEY`, la clé de l'API de l'ANU utilisée par le billet quantique. Sans elle, le site utilise un générateur de secours.

## Tests

Les tests de bout en bout utilisent Playwright et visent le site en ligne. Pour viser une autre adresse, on définit la variable `NOCLONE_URL`.

```bash
npx playwright install chromium webkit
npm run test:e2e
```

- `tests/rls.spec.ts` ouvre des comptes de test et vérifie qu'aucun client ne lit les données d'un autre, même entre amis checkés.
- `tests/pages.spec.ts` charge les pages principales à 1 440 et à 390 pixels de large, puis les pages publiques dans WebKit avec l'émulation d'un iPhone.
- `tests/coffre.spec.ts` range de l'argent dans un coffre, demande un retrait avec la passkey, l'annule puis attend qu'un autre s'ouvre. Il vérifie aussi que l'argent d'un coffre ne sort jamais autrement, qu'un retrait demande la passkey et que ces retraits restent privés, et affiche la page Coffres dans WebKit avec l'émulation d'un iPhone.
- `tests/detresse.spec.ts` active le code de détresse avec la passkey, puis vérifie que le code habituel ouvre le vrai compte et le code de détresse un faux compte presque vide, sans aucune donnée réelle. Il vérifie aussi que les opérations sensibles échouent en détresse, que l'accueil signale ensuite l'ouverture, que 5 codes faux bloquent l'ouverture, et affiche l'écran du code dans WebKit avec l'émulation d'un iPhone.
- `tests/billet.spec.ts` joue une partie complète du billet quantique, de l'émission au verdict, puis rejoue, sans erreur dans la console, sur ordinateur et dans WebKit avec l'émulation d'un iPhone. Il vérifie aussi que l'API du hasard renvoie 16 octets et leur source sans jamais montrer la clé, et refuse un nombre d'octets invalide.
- `tests/historique.spec.ts` ouvre l'historique du compte chèques depuis l'accueil, vérifie le solde, les filtres et la recherche, puis vérifie qu'un autre client trouve ce compte introuvable, sur ordinateur et dans WebKit avec l'émulation d'un iPhone.
- `tests/quittes.spec.ts` suit deux amis checkés qui notent leurs dépenses, les valident avec la passkey et ne règlent que la différence, puis annulent un règlement. Il vérifie aussi qu'on ne peut pas valider sans passkey ni à la place de l'autre, qu'un règlement ne vaut que pour le montant dû, que ces dépenses restent privées et invisibles en détresse, et affiche la page Quittes dans WebKit avec l'émulation d'un iPhone.
- `tests/regles.spec.ts` appelle directement les fonctions du serveur et vérifie qu'elles refusent un virement vers un non-ami, un délai de 0 ou de 31 jours, un montant plus gros que le solde, une demande de plus de 1 000 $ et une confirmation déjà utilisée.
- `tests/passkeys.spec.ts` vérifie la connexion par passkey après une déconnexion, et le refus d'un appareil sans passkey. Il vérifie aussi qu'une confirmation ne sert que pour son opération, que le Check refuse un code sans confirmation, le sien ou un code déjà utilisé, et qu'un client récupère son compte sur un appareil neuf avec son code de récupération, qui ne sert qu'une fois.
- `tests/virements.spec.ts` suit deux amis checkés. Il envoie un virement avec la passkey puis l'annule, attend qu'un autre parte, paie une demande et en refuse une autre. Il vérifie aussi qu'on ne peut pas envoyer d'argent sans passkey ni changer le montant signé, et affiche la page Virements dans WebKit avec l'émulation d'un iPhone.

Chaque exécution crée quelques comptes fictifs en example.com, et c'est pourquoi la CI ne lance pas ces tests. Les tests lisent l'adresse du projet Supabase et la clé publishable dans `.env.local`, ou à défaut dans `.env`, jamais la clé secrète. Sous Linux, WebKit demande une seule fois `sudo npx playwright install-deps webkit`.

On a aussi mené un test d'utilisabilité en classe, pendant la séance 14. La [feuille des tests d'utilisabilité](docs/tests/noclone-tests-utilisabilite.ods) rassemble les observations, le questionnaire SUS et les constats classés par sévérité.

## Documents

- [Proposition de projet et plan de travail (PDF)](docs/8web101-projet-libre-proposition-noclone.pdf) et sa [source HTML](docs/proposition.html)
- [Fiche d'analyse des besoins et persona (PDF)](docs/conception/8web101-fiche-analyse-persona-noclone.pdf) et sa [source HTML](docs/conception/fiche-analyse/index.html)
- [Maquettes fil de fer (PDF)](docs/conception/8web101-maquettes-fil-de-fer-noclone.pdf) et la [source des annexes](docs/conception/maquettes-annexes/index.html)
- [Charte graphique (PDF)](docs/conception/8web101-charte-graphique-noclone.pdf), version 2 sur le site livré, avec la [version 1](docs/conception/historique/8web101-charte-graphique-noclone-v1.pdf) et le [prototype interactif (PDF)](docs/conception/8web101-prototype-interactif-noclone.pdf)
- [Affiche (PDF)](docs/8web101-affiche-noclone.pdf), au format Lettre, avec les codes QR du site, du code et de la vidéo
- [Base de données, règles d'accès, délais et plafonds](docs/supabase/base-de-donnees.md)
- [Wiki](https://github.com/Cravilly-Olwen/noclone/wiki) : journal d'apprentissage et décisions
- [Tableau des tâches](https://github.com/users/Jerem-ctrl/projects/2) : une carte par tâche (T01 à T34), avec son responsable, son échéance et sa phase
- [Issues](https://github.com/Cravilly-Olwen/noclone/issues) : le détail de chaque tâche

## État du projet

La [version 1.0.0](https://github.com/Cravilly-Olwen/noclone/releases/tag/v1.0.0) est publiée le 20 décembre 2026. Le site est en ligne sur [noclone-fawn.vercel.app](https://noclone-fawn.vercel.app), toujours en mode démonstration, avec une minute pour un jour.

Avant elle, la bêta v1.0.0-beta est sortie le 9 décembre 2026. On l'a présentée en démonstration le 10 décembre 2026 (séance 14).

## Crédits

- Le style de la page du billet quantique et les images de son héros et de sa carte de fin viennent du modèle Crimson Reach de [Kedhareswer Naidu](https://kedhar.pages.dev), sous licence MIT ([texte de la licence](licences/crimson-reach.txt)).
- Les polices STIX Two Text et Geist de cette page sont sous licence SIL Open Font License 1.1 ([STIX Two Text](licences/OFL-stix-two-text.txt), [Geist](licences/OFL-geist.txt)). Leurs fichiers viennent des paquets Fontsource 5.3.1, en sous-ensemble latin.
