# Night Skate

A 3D skating chase for CSC-317 Computer Graphics. Shadow skates across an endless bridge, beats two bosses and escapes into the sunrise. One run takes about 3 to 5 minutes.

![Night Skate](docs/img/menu.jpg)

## Run it

You need a browser with WebGL2 (Chrome, Edge or Firefox) and one local web server. There is nothing to install or build for the game itself.

- **Windows with uv:** double-click `Play.cmd`. The game opens in its own window and uses the fast graphics card when the laptop has two. `uv` may download Python 3.12 the first time.
- **Any computer with Python 3:** run `python serve.py` in this folder, then open http://127.0.0.1:8094

Opening `index.html` directly does not work, because browsers block 3D models loaded from `file://`.

## Goal

| Stage | What to do |
| --- | --- |
| 1. Moonlight Bridge | Collect rings. They fill the chaos bar, and a fuller bar makes Shadow faster. |
| 2. Eclipse | A rival who skates like Shadow. Dodge his bump, burning trail and spin, then hit back. Below half health he also teleports. |
| 3. Flood District | The road under water, then a round tunnel where you can skate up the walls and over the ceiling. Go through the gaps in the laser gates. |
| 4. Black Doom | A giant with an eye laser, meteors and a hand slam. |
| 5. Sunrise | Super Shadow races through the golden gates. After the last one he keeps flying while the credits roll. |

You have five health points. Every 100 rings you collect gives one back, and beating a boss gives two. A green capsule high on the tunnel wall also gives two. Catch a whole ring pattern for five extra rings. If you lose, you retry the same stage and the boss is 20% weaker.

## Controls

| Input | Action |
| --- | --- |
| A / D or arrows | Steer. Double-tap to dash exactly one lane (a barrel roll as Super Shadow) |
| W / S | Faster / slower. As Super Shadow: fly up / down. Diving makes him faster |
| Space | Jump. Press again in the air for a homing attack on a drone or boss. As Super Shadow outside a boss fight: boost |
| V or left click | Chaos Spear, costs 5 rings. One to three bolts, depending on the chaos level. Super Shadow throws five at once, twice, then reloads for 3 seconds |
| F | Teleport kick after a clean dodge. As Super Shadow: a charged punch throws the boss, then Shadow dashes after him for a second one |
| X, then F | Chaos Control (slow time), then a three-kick combo |
| E | Super Shadow when the bar is full, once per boss fight, 26 seconds. Press again for Chaos Blast |
| Mouse drag | Turn the camera |
| C | Camera: normal, high or close |
| T | Skating style: Neon 1.0, Omega 1.1 or Alpha. Works at any moment |
| L | Show the ring lighting in parts: ambient, diffuse, specular |
| M, Esc, R, Q, F3 | Music on or off (sounds stay), pause, restart, main menu (when paused), frame rate |

**Free run:** press F in the main menu. Two minutes through the same places without enemies. Super Shadow is ready at any time and Shadow cannot lose.

Useful for a demo: add `?stage=1` (Eclipse), `?stage=2` (Flood and tunnel), `?stage=3` (Black Doom) or `?stage=4` (Sunrise) to the address to start there. `?auto=1` lets a robot play.

## Code map

| File | Job |
| --- | --- |
| `src/main.js` | Input, the frame loop and what happens on each game event |
| `src/rules.js`, `attacks.js`, `course.js`, `rings.js` | Game rules, boss attacks, the road and the random ring patterns. No graphics |
| `src/fightMoves.js` | Kicks, combo, punches and blast: timing, positions and camera shots |
| `src/camera.js` | Third-person camera and cinematic shots |
| `src/lighting.js`, `mood.js` | Lights, sky, rain, fog and the colours of each stage |
| `src/phong.js` | Phong lighting written by hand (rings and gates) |
| `src/bridge.js` | Endless bridge, city, wet road and mirror reflection |
| `src/tunnel.js` | The round tunnel and the function that bends the floor |
| `src/bloom.js` | Glow, light shafts and colour grading |
| `src/player.js`, `shadow.js`, `skating*.js`, `combat.js` | Shadow's model, skating and fighting |
| `src/bosses.js`, `eclipse.js`, `doom.js` | The bosses and how their attacks look |
| `src/chaosTrail.js`, `ghosts.js`, `energy.js`, `blast.js` | Chaos trail, dash copies, lightning on the body, Chaos Blast |
| `src/spears.js`, `fist.js` | Lightning spears, energy around the charged fist |
| `src/wake.js`, `splash.js`, `effects.js`, `aura.js` | Water spray, sparks and the golden glow |
| `src/props.js` | Rings, crates, walls, drones, boost pads and gates |
| `src/hud.js`, `credits.js`, `sound.js` | 2D display, rolling credits, music and sounds |
| `src/robot.js` | Robot player for tests and demos |

## Tests

```
node --test rules.test.mjs
```

A robot plays the whole game without graphics at different skill levels and frame rates, and checks that it can always be finished. Needs Node.js 22 or newer.

## Credits

- [Three.js](https://threejs.org) 0.169, MIT licence, in `vendor/`
- [Shadow The Hedgehog](https://sketchfab.com/3d-models/shadow-the-hedgehog-14bd84573d5a437e89dbcd752d5993c1) and [Super Shadow The Hedgehog](https://sketchfab.com/3d-models/super-shadow-the-hedgehog-c55926f7eeab424bac8efed8cb3db076) by HiddenMatrixYT, CC BY 4.0
- [Eclipse the Darkling](https://sketchfab.com/3d-models/eclipse-the-darkling-dd3bc6f8ad0c4725864046c56f16cf85) by DetexkiModels, CC BY 4.0
- [Black Doom](https://sketchfab.com/3d-models/black-doom-sonic-x-shadow-generations-febd19a132d44a438f311ef7a033dac2) by Guilherme Navarro, CC BY 4.0
- Kick, punch, flying and hit movements sampled from Adobe Mixamo animations
- Skating: our own code and numbers, studied from a skate cycle video by the animator A.08 (https://80.lv/articles/take-a-look-at-this-cool-skate-cycle-of-shadow-the-hedgehog)
- Teleport sound: a clip from [soundinstants.com](https://soundinstants.com/sound/shadow-teleportation-chaos-control). Chaos Blast sound: a clip uploaded by SkittishSaiko to the EaseUS soundboard. Both were shortened or made quieter. We do not own them.
- Music and some sounds come from existing recordings and a [reference video](https://www.youtube.com/watch?v=8ZWUHCdD4_0&t=124s). We do not own them. They are here for a class project only.
- Shadow, Eclipse and Black Doom are characters owned by SEGA. This is a non-commercial student project.
- AI assistants (Claude, ChatGPT (Codex) and Gemini) were used to write and test code.

The models were scaled, relit and animated in code. Their files are unchanged apart from their names.
