# Steve Runner (Blocky Runner)

An endless 3D procedural voxel runner game built for the browser. Featuring dynamically generating biomes, full rigid-body physics, and unified cross-platform input support.

## 🎮 Gameplay Features
- **Endless Procedural Generation**: The track, obstacles, collectable diamonds, and scenery generate infinitely as you run.
- **Dynamic Biomes**: The game features a lush **Forest** biome and a pitch-black, crystal-lit **True Cave** biome. The environment seamlessly alternates every 200 points to keep the gameplay fresh!
- **True Cave Experience**: The Cave level is completely enclosed by a solid ceiling, dense jagged walls, sharp stalagmites, and glowing procedural neon crystals that cast real-time PointLights on the stone.
- **Cross-Platform Controls**:
  - **PC:** Use `A` / `D` or Left/Right Arrow keys to switch lanes, `SPACE` to jump, and `S` or Down Arrow to crouch under floating obstacles.
  - **Mobile:** Intuitive touch gestures. Swipe Left/Right to change lanes, swipe Up to jump, and swipe Down to slide.
- **Physics Engine**: Powered by `cannon-es` for realistic rigid-body collisions, gravity, and lane-shifting dynamics.
- **Responsive UI**: A fully responsive, Minecraft-inspired HUD that scales cleanly across desktop and mobile screens.

## 🛠️ Technology Stack
- **JavaScript (ES6+)**: Core game logic and architecture.
- **Three.js**: 3D rendering engine handling lights, shadows, procedural geometry, and `.glb` model loading.
- **Cannon-es**: Lightweight 3D physics engine for jump arcs, falling, and rigid-body obstacle collisions.
- **Vite**: Ultra-fast modern frontend build tool and development server.

## 🚀 Quick Start / Local Development

1. **Clone the repository**
   ```bash
   git clone git@github.com:Dilshan615/steve_runner.git
   cd steve_runner
   ```

2. **Install dependencies**
   Ensure you have Node.js installed, then run:
   ```bash
   npm install
   ```

3. **Start the development server**
   ```bash
   npm run dev
   ```

4. **Play the Game**
   Open the local URL provided by Vite (usually `http://localhost:5173/`) in your browser. Choose your starting biome and click "START GAME".

## 📁 Project Structure
- `index.html`: The main entry point, containing the game canvas container and HUD overlay.
- `style.css`: All CSS styling for the responsive UI, HUD, menus, and typography.
- `main.js`: The monolithic game engine containing:
  - Three.js Scene Setup & Lighting
  - Cannon-es Physics Initialization
  - GLTF Model Loading (`/public/model.glb`)
  - Procedural Biome Generation & Spawning Logic (Obstacles & Diamonds)
  - Game Loop (`update` and `animate`)
- `public/`: Directory containing static assets like 3D models (`model.glb`).

## 👨‍💻 Developer Notes
This project was recently modernized from a legacy script tag setup to a modular Vite application. The Biome system was heavily refactored to allow for instant, memory-leak-free swapping of the entire environment tree (`sceneryGroup.clear()`) during runtime!
