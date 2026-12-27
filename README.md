# KINETIC

Prototype jouable de **Pong roguelite en vue verticale**, développé en **TypeScript + Vite + Canvas 2D** (sans moteur de jeu), installable en **PWA** sur Android.

## Démarrage rapide (NixOS)

```bash
# Entre dans le dev shell contenant Node 22 et pnpm
nix develop

# (Si ce dossier n'est pas encore un dépôt git, utilisez `nix develop path:.`)
pnpm install
pnpm dev
```

Commandes utiles :
- `pnpm dev` : serveur de développement Vite
- `pnpm typecheck` : vérification stricte TypeScript
- `pnpm build` : vérification TypeScript + build de production PWA (`dist/`)
- `pnpm preview` : prévisualiser la PWA buildée en local
- `pnpm icons` : régénérer les icônes PNG PWA dans `public/` (script Node sans dépendance)

## Contrôles

| Action | Desktop | Android (tactile) |
| --- | --- | --- |
| Déplacement | Souris, `Q`/`D`, `←`/`→` | Glissement horizontal sur l'arène |
| Parade / Smash (**150 ms**) | `Clic gauche` ou `Espace` | Bouton **PARADE** |
| Onde de choc (Énergie de rallye) | `Clic droit` ou `Shift` | Bouton **ONDE DE CHOC** |
| Pause | `P` ou `Échap` | Bouton `II` |

## Architecture

```text
src/
├── engine/
│   ├── types.ts        # Constantes d'arène (540×960), palette, types partagés
│   ├── EventBus.ts     # Bus d'événements typé (hooks roguelite)
│   ├── InputManager.ts # Entrées desktop + tactile unifiées
│   ├── AudioSynth.ts   # SFX procéduraux Web Audio (zéro asset)
│   └── GameEngine.ts   # Boucle principale, hitstop (52 ms), screen shake, rendu
├── entities/
│   ├── Ball.ts         # Physique de courbe (spin), traînée dynamique
│   ├── Paddle.ts       # Raquette joueur, fenêtre de parade (150 ms)
│   └── EnemyBoss.ts    # Zone de but boss + bouclier/raquette IA
├── systems/
│   ├── PhysicsSystem.ts   # Sub-stepping, angle [-1..1], spin, Perfect Hits
│   ├── RallySystem.ts     # Multiplicateur de tension, énergie & paliers
│   ├── ParticleSystem.ts  # Particules géométriques, ondes, callouts
│   └── RelicSystem.ts     # Reliques branchées sur l'EventBus
└── ui/
    ├── HUD.ts          # HUD minimaliste + boutons tactiles Android
    └── Overlay.ts      # Écrans Titre, Pause, Draft de reliques, Game Over
```

### Hooks exposés par `EventBus`

- `onPaddleHit` : impact sur la raquette joueur (angle, vélocité, spin)
- `onPerfectHit` : parade/smash réussi (annule la courbe adverse, dégâts & vitesse bonus)
- `onWallBounce` : rebond sur un mur latéral
- `onEnemyHit` : impact sur le bouclier IA ou la zone de but ennemie
- `onRallyThreshold` : palier de rallye franchi (5, 10, 15...)

## Déploiement PWA automatique (GitHub Releases → GitHub Pages)

Le workflow `.github/workflows/deploy.yml` :
1. se déclenche à chaque **release publiée** (`release: [published]`) ou manuellement (`workflow_dispatch`),
2. build la PWA avec `pnpm` en injectant automatiquement `VITE_BASE_PATH` pour GitHub Pages,
3. publie `dist/` sur GitHub Pages.

Dans les paramètres du dépôt GitHub, activez **Settings → Pages → Source : GitHub Actions**. Grâce à `registerType: 'autoUpdate'`, l'application Android installée depuis l'URL GitHub Pages se mettra à jour automatiquement à chaque nouvelle release.
