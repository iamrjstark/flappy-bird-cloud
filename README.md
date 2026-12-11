# PIXEL FLAP — Retro Arcade Flappy Bird

A retro arcade Flappy Bird-style browser game built with **HTML5 Canvas**, **CSS**, and **vanilla JavaScript** (no React, external game engines, or paid APIs).

## Features

- **Retro Arcade Styling:** Cabinet bezel, subtle CRT scanlines, pixel-style UI, parallax clouds/skyline, animated bird, and particle effects.
- **Responsive Controls:** Keyboard (`Space`, `ArrowUp`, `W`), mouse click, and touch (`pointerdown`), plus `P`/`Esc` to pause and `M` to mute.
- **Increasing Difficulty:** Pipe speed increases, gaps tighten, spawn intervals shorten, and pipes oscillate vertically at score `15+` (`LVL 1`–`LVL 8`).
- **8-Bit Web Audio Synthesizer:** Procedural flap, point, milestone fanfare, and crash sound effects with zero external audio files and a mute toggle.
- **Nickname Entry & Personal Best:** Prompts for a player nickname (`2–12` characters) and tracks personal best score.
- **Medals & Milestones:**
  - 🥉 **Bronze:** 5+
  - 🥈 **Silver:** 15+
  - 🥇 **Gold:** 30+
  - 💎 **Platinum:** 50+
- **Local Leaderboard:** Displays top 10 local runs, clearly labeled **LOCAL ONLY**.

## Controls

| Action | Input |
| :--- | :--- |
| Flap / Start / Retry | `Space`, `↑`, `W`, or Click / Tap |
| Pause / Resume | `P` or `Esc` |
| Mute / Unmute SFX | `M` or **SFX** button |

## Project Structure

```text
flappy-bird-cloud/
├── .gitignore
├── README.md
└── public/
    ├── index.html   # Arcade layout, overlays, and local leaderboard panel
    ├── style.css    # Retro arcade styling and responsive grid
    └── game.js      # Canvas game loop, Web Audio SFX, and storage adapter
```

## Architecture & LocalStorage Implementation

All persistence in `public/game.js` is isolated behind `LocalStorageAdapter` (`scoreService`), making it straightforward to swap in a cloud backend (such as Firebase Firestore) later without rewriting the game loop or UI:

| `localStorage` Key | Purpose |
| :--- | :--- |
| `pixelflap_nickname_v1` | Saved player nickname |
| `pixelflap_personal_best_v1` | Player's highest recorded score |
| `pixelflap_local_leaderboard_v1` | Top 10 local runs (`nickname`, `score`, `medalId`, `createdAt`) |
| `pixelflap_muted_v1` | Saved audio mute state (`true` / `false`) |

## Running Locally

Serve the `public/` directory with any static HTTP server, for example:

```bash
npx serve public
```

Then open the local URL in your browser.
