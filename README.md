# Tucana Music

Lecteur audio moderne, fluide et épuré conçu pour **Tucana**, utilisable dès maintenant comme application installable (APK de test via GitHub Actions ou PWA) puis intégrable comme lecteur système sur ROM custom.

## Fonctionnalités principales

- **Fluidité & transitions continues** : navigation animée par ressorts, lecteur compact extensible vers le plein écran, micro-interactions compositor-only (`transform`, `opacity`).
- **Thème adaptatif soft** : **Système**, **Clair** et **Sombre** (sans couleur accentuée agressive, teinte atmosphérique très douce extraite automatiquement des pochettes).
- **Paroles dynamiques synchronisées au rythme** :
  - Activables/désactivables dans **Paramètres**.
  - Illumination mot par mot et pulsation douce calée sur l’analyse audio temps réel.
  - **Mode hors ligne** : cache local persistant + moteur de composition rythmique embarqué (analyse BPM & enveloppe d’énergie RMS des fichiers locaux).
  - **Mode en ligne** : recherche automatique sur **LRCLIB** (paroles LRC synchronisées) avec synthèse complémentaire serveur optionnelle.
  - Import direct de fichiers `.lrc` / `.txt`.
- **Playlists & organisation intelligente** :
  - Tri par récents, titre, artiste, écoutes et durée.
  - Playlists automatiques dynamiques (*Favoris*, *Nuit calme*, *Focus continu*, *Élan doux*, *À redécouvrir*).
  - Générateur de playlist intelligente à partir d’une ambiance (hors ligne et en ligne).
- **Intégration système & îlot dynamique** :
  - API `MediaSession` native pour les notifications Android, l’écran verrouillé et les îlots dynamiques des ROM custom.
  - Capsule d’îlot dynamique extensible intégrée à l’interface (désactivable dans **Paramètres**).
- **Import audio local** : lecture réelle de vos fichiers MP3, FLAC, WAV, M4A et OGG avec égaliseur 3 bandes et pochette automatique.

## Compiler l’APK via GitHub Actions

1. Poussez ce dépôt sur GitHub (branche `main`).
2. Ouvrez l’onglet **Actions** → workflow **Build Tucana Music APK**.
3. À la fin du build, téléchargez l’artifact **`TucanaMusic-debug-apk`** (`TucanaMusic-debug.apk`).
4. Installez l’APK directement sur votre appareil Tucana pour tester l’interface, les animations et les paroles.

## Intégration future en application système (ROM Tucana)

Le fichier `android-notes/Android.bp` est prêt à être copié dans votre arbre AOSP / LineageOS / crDroid (`packages/apps/TucanaMusic/` ou `vendor/.../prebuilt/`) afin de remplacer l’application musicale par défaut en `privileged: true`.

## Développement local

```bash
npm install
npm run dev
```

Tests unitaires de la logique pure (paroles, synchronisation, tri et playlists intelligentes) :

```bash
npx tsx --test src/utils/lyricsEngine.test.ts src/utils/smartPlaylist.test.ts
```
