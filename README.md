# Breakaway

A standalone 60-second interactive bridge chase for CSC-317. The original project is separate.

## Play offline
Extract the entire ZIP. With uv and Python 3.12 already cached, double-click Play.cmd, open http://127.0.0.1:8094 in a WebGL2 browser and press Enter. No npm install or build is required. Keep the terminal open. Ctrl+C stops the server.

## Win
- 0–20 s. Steer through rings. Small rings give one and large rings give five. Sidestep missile locks, jump the barricade and double-tap Space during the Chaos Ball prompt to teleport into the low drone and return for ten rings. Hits cost ten rings and one health segment. Keep collecting during combat.
- 20–35 s. Dodge red lanes and jump over waves. Press F after evading to teleport and kick for 20 rings. Drain the first 50 HP. For double lane attacks, steer into the unmarked lane. Double-tap A or D to dash. Jump into a charging opponent for spin damage.
- 35–40 s. Bank rings on the flooded bridge.
- 40–55 s. Super activates automatically when you have 50 rings and spends them. Press V once for a spear. Drain the last 75 HP. X slows world time to 15% for three real seconds. Press F during Control for a four-hit combo costing 20 rings. B blasts incoming attacks and knocks Eclipse back. X, B and V each work once per transformation. Combo deals 40, Blast 25, Spear 20 and Super Snap 30. The 60 seconds count world time, followed by a three-second victory camera. Rank rewards health, pickups, evades, combat and gates.
- 55–60 s. Follow the yellow markers through at least three of four gates. Five hits end the run.

A/D steer, W/S adjust pace before the exit, Space jumps. C switches camera, drag to orbit. Escape pauses, M mutes audio, R restarts, F3 shows frame rate.

## Technical notes
Three.js renders animated GLB rigs and procedural bridge geometry using perspective projection, dynamic lighting, textured materials, a reflected camera view, GLSL water and bloom. Gameplay uses timed attacks and position checks. Run `node --test race.test.mjs` with Node.js LTS.

## Credits
Music supplied by the team as I Want Out. Verify redistribution permissions for the assets and soundtrack before publishing.

[Eclipse the Darkling](https://sketchfab.com/3d-models/eclipse-the-darkling-dd3bc6f8ad0c4725864046c56f16cf85) by DetexkiModels, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The supplied GLB is renamed eclipse.glb, scaled and animated at runtime.

[Shadow The Hedgehog](https://sketchfab.com/3d-models/shadow-the-hedgehog-14bd84573d5a437e89dbcd752d5993c1) by [HiddenMatrixYT](https://sketchfab.com/HiddenMatrixYT). The supplied GLB lists [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The file is included unchanged as `shadow.glb`. Runtime changes include scaling, lighting, skate jets and procedural poses. Three.js and its GLTFLoader and BufferGeometryUtils modules are version 0.169.0, distributed under `vendor/LICENSE.txt`.

[Super Shadow The Hedgehog](https://sketchfab.com/3d-models/super-shadow-the-hedgehog-c55926f7eeab424bac8efed8cb3db076) by HiddenMatrixYT. The supplied GLB lists CC BY 4.0. Runtime changes align the rest pose and add procedural animation and lighting. The team supplied ring.mp3 and the video used for snap.mp3. Arc and surge use excerpts from [the reference clip](https://www.youtube.com/watch?v=8ZWUHCdD4_0&t=124s) at 2m04–2m12 with some underlying music. 

Adobe Mixamo Flying Kick, Roundhouse Kick, Mma Kick, Spin Flip Kick and Hit Reaction on X Bot, sampled in Blender 4.5 LTS. The game maps sampled limb directions to the supplied rigs using src/combat.js. The kick uses the first 28 poses and the reaction uses the upper body. The combo adds trimmed limb samples in src/strikes.js with contact near 44% of each clip. The raw FBX files and X Bot mesh are excluded.


