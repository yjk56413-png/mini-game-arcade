# Juicy Slash — Arcade Fruit Slicing Mini-Game

A polished, static HTML5 Canvas arcade fruit-slicing game built with vanilla **HTML5**, **CSS3**, and **JavaScript**. Designed to run directly in any modern desktop or mobile browser and deploy effortlessly on **Cloudflare Pages** with zero build steps, backend services, or external dependencies.

## Features

- **Dynamic Fruit & Hazard Physics**: Seven original vector-drawn fruits (Watermelon, Orange, Apple, Kiwi, Strawberry, Dragonfruit, and rare Golden Starfruit) plus Bombs launch across the arena with parabolic arcs and responsive screen-scaled trajectories.
- **Mouse & Touch Slicing**: Unified Pointer Events with line-segment-to-circle hit detection so fast swipes never miss a target, rendered with a glowing tapered blade trail.
- **Combo Scoring**: Slice 3 or more fruits in a single swipe window to earn escalating combo bonuses (`+20`, `+30`, `+40`, etc.), combo banners, and ascending arcade chimes.
- **60-Second Countdown & Bonus Time**: Urgent 10-second countdown warning, escalating wave pacing, and `+3s` bonus time from Golden Starfruits.
- **Full Game Controls**: Start, Pause/Resume, Restart, Sound On/Off toggle (with persisted preference), and automatic local high-score saving via `localStorage`.
- **Procedural Audio & Particles**: Built-in Web Audio API sound effects (blade whoosh, juicy pops, combo arpeggios, bomb thud, countdown ticks) and Canvas 2D sliced halves, juice droplets, splatters, and floating popups.
- **Responsive Arcade UI**: Adapts cleanly to mobile portrait, tablet, and desktop viewports with high-DPI (`devicePixelRatio`) canvas crispness.

## Project Structure

```text
mini-game-arcade/
├── index.html   # Semantic HTML5 layout, HUD bar, and game state overlays
├── style.css    # Responsive arcade styling, animations, and glassmorphic UI
├── game.js      # Canvas 2D engine, procedural artwork, physics, input & Web Audio
└── README.md    # Project overview and deployment instructions
```

## Controls

- **Desktop**: Click and drag across fruits with the mouse to slice.
- **Mobile / Tablet**: Touch and swipe across fruits with your finger.
- **Keyboard Shortcuts**:
  - `P` or `Escape` — Pause / Resume
  - `R` — Restart round
  - `M` — Toggle Sound On / Off
  - `Space` or `Enter` — Start from the title screen

## Local Preview

Because the game uses standard static HTML, CSS, and classic JavaScript with procedural Canvas artwork and Web Audio synthesis, you can open `index.html` directly in your browser without running a local development server.

## Deploying to GitHub & Cloudflare Pages

1. **Push to GitHub**:
   - Create a new repository on GitHub (e.g., `mini-game-arcade`).
   - Initialize Git in the project folder, commit `index.html`, `style.css`, `game.js`, and `README.md`, and push to `main`.
2. **Deploy on Cloudflare Pages**:
   - Log in to the Cloudflare Dashboard and open **Workers & Pages** → **Create** → **Pages** → **Connect to Git**.
   - Select your GitHub repository.
   - Use these static build settings:
     - **Framework preset**: `None`
     - **Build command**: *(leave blank)*
     - **Build output directory**: `/` (root)
   - Click **Save and Deploy**.
