# Pexi: French (Canada) App Store listing

Written 2026-12-04 (distribution plan, "a French store listing"). The fr-CA localization in App Store Connect.
Every fact is the English listing's (`listing.md`), said in the app's own French voice (tu, as in the app).
Lengths are checked against Apple's limits by a script (name and subtitle 30, keywords 100, promotional text 170).

**When it goes up.** Build 16 (1.0.1) declares English only, so on a French iPhone it opens in English until the
shopper picks French in Settings. 1.0.2 declares French, and then the listing and the app match. Putting this
listing on 1.0.1 is Jamin's call; the recommendation is to attach it to 1.0.2.

## Store text

**Name** (22 of 30):

```
Pexi : Prix d’épicerie
```

**Subtitle** (28 of 30):

```
Bon prix ou pas ? Scanne-le.
```

**Promotional text** (159 of 170; the line that says what Pexi does that the other apps don't, see listing.md):

```
La plupart des applis cherchent le magasin le moins cher. Pexi te dit si le prix devant toi est excellent, bon, raisonnable ou mauvais, directement en magasin.
```

**Description:**

```
Est-ce un bon prix ? Pexi te le dit en quelques secondes, directement devant la tablette.

Pointe ta caméra vers un code-barres, entre le prix de l’étiquette, et Pexi te donne un verdict clair d’un coup d’œil : Excellent prix, Bon prix, Prix raisonnable ou Mauvais prix.

CE QUE TU OBTIENS
- Un verdict sur le prix que tu as en main, pas une circulaire à faire défiler.
- La fourchette des prix que Pexi a vus pour ce produit, et d’où viennent ces prix.
- Recherche par nom : pas de code-barres ? Tape le nom du produit.
- Tes propres limites : décide toi-même à partir de combien moins cher c’est un excellent prix.
- Tes articles enregistrés pour les produits que tu achètes souvent, et tes scans passés.
- En français et en anglais, avec un thème clair ou sombre.

COMMENT PEXI LE SAIT
Pexi compare ton prix aux prix qu’il connaît pour ce produit et pour des produits semblables, avec de nouveaux prix chaque semaine. Les prix viennent de données ouvertes publiées par d’autres organisations et des prix entrés par les gens qui utilisent Pexi. Quand Pexi n’a pas de prix en magasin pour un produit, il montre une fourchette estimée et l’indique clairement. Dis à Pexi quand un verdict était faux et corrige le prix : la prochaine personne aura une meilleure réponse. L’écran Conditions, confidentialité et données dans l’app cite chaque source, et une page de licences liste les composants libres. Pexi n’est affilié à aucun magasin ni à aucune marque.

CONFIDENTIALITÉ
Aucun compte, aucune connexion. Pexi n’envoie ni photos ni images de la caméra. Si ton téléphone permet la localisation, seule une zone approximative d’environ un kilomètre est envoyée, jamais ta position exacte. Tu lis les Conditions, confidentialité et données une fois à l’ouverture, et tu peux les relire n’importe quand dans Réglages. Les mots que tu tapes ou scannes sur un emballage sont envoyés à Claude, d’Anthropic, pour estimer les prix ; tu peux désactiver ça dans Réglages. Tu choisis si tu aides à améliorer Pexi, et tu peux changer d’avis n’importe quand. Tu peux demander la suppression de tes données dans Réglages. Tous les détails sont dans la politique de confidentialité.

PEXI PLUS
Pexi est gratuit, avec 10 scans de code-barres par semaine. Pexi Plus te donne 100 scans de code-barres par semaine, assez pour vérifier tout ton panier, pour 3,99 $ CA par mois ou 29,99 $ CA par année. L’abonnement se renouvelle automatiquement, sauf si tu l’annules dans les réglages de ton identifiant Apple au moins 24 heures avant la fin de la période en cours.

BON À SAVOIR
- Pexi a besoin d’une connexion Internet pour répondre.
- Les prix et les estimations sont donnés à titre d’information. Vérifie le prix à la caisse.

Conditions d’utilisation : https://xu826jamin.github.io/pexi/terms-fr.html
Politique de confidentialité : https://xu826jamin.github.io/pexi/privacy-fr.html
```

**Keywords** (98 of 100; no spaces; none of the words already in the name or subtitle; from
`docs/distribution/research/competitors-2026-12.md` section (c), with "cher" swapped for "magasin" because "pas cher"
searches return travel apps):

```
code-barres,scanner,comparateur,comparer,économiser,panier,inflation,canada,québec,aubaine,magasin
```

**What's New** (1.0.2):

```
Tu arrives à la caméra plus vite, Pexi parle maintenant français partout, et tu peux parler de Pexi à un ami depuis Réglages. Et plusieurs petites corrections.
```

**Screenshot captions:** `captions.json` ("fr"); captioned images in `screenshots-captioned/iphone-6.9-fr` and
`iphone-6.3-fr`. Recapture the French frames after 1.0.2 is live on the server: the current French captures show two
app bugs fixed in 1.0.2 (an English "saved" in the Saved list, English category tags under French search results).
The butter frame's product name comes from the catalogue in English ("Lactantia Butter"); pick a product with a French
catalogue name for the French verdict frame when recapturing.

## Checks before pasting

- Checked 2026-12-04: both links above answer 200, and the four verdict words in the description are the app's own
  French verdict strings (`vd_zone_great` to `vd_zone_bad`).
