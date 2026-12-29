# KINETIC v1.0

**Pong roguelite vertical** développé en **TypeScript + Vite + Canvas 2D** (zéro moteur externe), installable en **PWA** sur desktop et Android.

## Démarrage rapide (NixOS)

```bash
nix develop
pnpm install
pnpm dev
```

Commandes utiles :
- `pnpm dev` : serveur de développement Vite
- `pnpm typecheck` : vérification stricte TypeScript
- `pnpm verify` : suite de tests headless (secteurs, biomes, caps, reliques, succès, physique, anti-stall, K.O. instantané)
- `pnpm build` : vérification TypeScript + build de production PWA (`dist/`)
- `pnpm preview` : prévisualiser la PWA buildée en local
- `pnpm icons` : régénérer les icônes PNG PWA dans `public/`

## Boucle de jeu

- **5 secteurs × 4 salles** (puis **Mode Infini `MK-2+`** après avoir vaincu `NEXUS-05`) :
  1. **DUEL** : gardien rapide + ligne de briques + cibles d'Éclats `◇`.
  2. **Choix de route** : **BRÈCHE** (casse-brique pur), **ESSAIM** (raquettes sbires à PV) ou **COFFRE** (3 noyaux dorés `◇`).
  3. **Choix de route** : **ÉLITE** (modificateur d'arène intense) ou **AUTEL** (événement risque/récompense avant le boss).
  4. **BOSS** : `AEGIS-01`, `REMPART-02`, `HYDRA-03`, `GEMINI-04`, `NEXUS-05`.
- **Objectif clair** : traverse le mur cassable et touche la ligne de but supérieure = **K.O. / Victoire instantanée** (ou brise les 3 noyaux dorés dans un Coffre).
- **Mécaniques d'arène** : briques fragiles/blindées/explosives `✦`, bumpers cinétiques, Porte Turbo perforante, zones de Flux/Vent (annulées par une Parade Parfaite) et cibles d'Éclats `◇`.
- **5 biomes procéduraux & audio adaptés** : *Nexus Cyan*, *Forge Ambre*, *Voûte Émeraude*, *Observatoire*, *Citadelle Rouge*.
- **Méta-progression persistante** : monnaie **Éclats (`◇`)**, **Forge** (7 améliorations dont *Coque Renforcée* `3 → 5 PV` et *Départ Turbo*), **11 succès** avec récompenses automatiques, réglage *Effets doux/max* et audio persistant.
- **Reliques de run plafonnées** : aucun stacking infini (`maxStacks 1–2`), raquette plafonnée à `168 px`, multi-balles alliées vertes (`Double Écho`, `Écho Solaire`) et synergies de briques/bumpers.

## Contrôles

| Action | Desktop | Android (tactile) |
| --- | --- | --- |
| Déplacement | Souris, `Q`/`D`, `←`/`→` | Glissement horizontal sur l'arène |
| Parade / Smash (**130 ms**) | `Clic gauche` ou `Espace` | Bouton **PARADE · SMASH** |
| Onde de Choc (multi-balle, perce, étourdit) | `Clic droit` ou `Shift` | Bouton **ONDE DE CHOC** |
| Raccourcis menus (Draft / Autel) | `1` / `2` / `3`, `Entrée` | Toucher une carte |
| Pause | `P` ou `Échap` | Bouton `II` |

## Architecture

```text
src/
├── engine/
│   ├── types.ts          # Constantes, caps durs, palette et types partagés
│   ├── EventBus.ts       # Bus d'événements typé
│   ├── InputManager.ts   # Entrées desktop + tactile unifiées
│   ├── AudioSynth.ts     # Synthé Web Audio procédural par biome
│   ├── BiomeRenderer.ts  # 5 biomes procéduraux + particules ambiantes
│   └── GameEngine.ts     # Boucle principale, hitstop, transitions, états
├── entities/
│   ├── Ball.ts           # Multi-balles (principale, alliée, hostile), spin, perforation
│   ├── Paddle.ts         # Raquette plafonnée (168 px), parade & arc d'onde
│   └── EnemyBoss.ts      # Secteurs, choix de route, murs, sbires, boss & télégraphes
├── systems/
│   ├── PhysicsSystem.ts     # Sub-stepping, briques AABB, anti-stall, K.O. instantané
│   ├── ArenaHazards.ts      # Bumpers, Porte Turbo, zones de Flux, cibles ◇
│   ├── RallySystem.ts       # Multiplicateur plafonné & énergie
│   ├── RelicSystem.ts       # 11 reliques équilibrées (maxStacks 1–2) + Réparation
│   ├── MetaSystem.ts        # Forge permanente, réglages & records (localStorage)
│   ├── AchievementSystem.ts # 11 succès persistants + récompenses ◇
│   └── ParticleSystem.ts    # Particules géométriques, ondes & callouts
└── ui/
    ├── HUD.ts            # Bandeau secteur, flux, reliques sur 1 ligne & contrôles
    └── Overlay.ts        # Titre, Forge/Succès, Guide, Pause, Draft, Autel, Victoire, Fin
```

## Déploiement PWA (GitHub Releases → GitHub Pages)

Le workflow `.github/workflows/deploy.yml` build la PWA avec `pnpm` et la publie automatiquement sur GitHub Pages à chaque release publiée.
