# Scifi Shooter

A fast first-person shooter for the browser. Free-for-all and team deathmatch across floating neon rooftops, with a sniper, a pistol and a knife, and a shotgun and an SMG to find. Space jumps, and jumps again in the air; push towards a crate or an edge within reach to climb it; Shift dashes, on the ground or in the air. Falling off kills you, but there are rails wherever there is nothing below: they stop you on foot, and a jump goes over them. A few crates, two near the middle and one in each corner, hold a shotgun, an SMG or a pistol, each in a light of its own colour, and never the one you already have: E takes it in place of your second weapon, and you keep it, even after dying, until you take another. An empty crate has another one after 25 seconds. Health comes back by itself 4 seconds after the last hit. Hurting somebody another player finishes counts as an assist.

A match ends on its last kill: bullet time with the camera on the shot, then VICTORY or DEFEAT over the winner, and only then the scores (`src/finale.js`).

Kills earn style: name the trick, chain them, and climb from Dusty to SSSingularity before the bar drains (`src/combo.js`). It is only for show and does not count towards the score.

The knife slashes on a click and parries on the right button. A parry that stops a slash stuns whoever made it.

**Play:** https://anaydbcp.github.io/scifi-shooter/

## How it works

- `shared/` is the whole simulation: movement, weapons, collision, bots and rules. The server runs it to decide, the browser runs the same code to predict your own fighter and to host offline matches.
- `server/` is a Cloudflare Worker. Each room is one Durable Object ticking 20 times a second. A private room is a `shared/lobby.js`: people gather, pick sides, and the host starts the match for everybody; no bots. Shots are checked against where targets were on the shooter's screen.
- `src/` is the three.js client.
- `shared/maps.js` describes the rooftops once; both what you see and what you bump into come from it. Rails are not in the list: they are worked out from the slabs.
- `tools/` turns the raw packs into `public/models` and `public/sounds`. `tools/pack.mjs` is the last step for the models: a simpler body for shadows and distance, and compression.
- `src/fit.js` lowers the drawing resolution on machines that cannot keep up.
- `test/stage.html`, `test/anims.html`, `test/ui.html` and `test/audio.html` show the map, the characters, the interface and the sounds on their own while `npm run dev` is running.

If anything in `shared/` changes, bump `VERSION` in `shared/config.js`, then deploy the server and push the client together.

## Working on it

```
npm install
npm run server        # the multiplayer server on :8787
npm run dev           # the game on :5180
npm test              # simulation tests
node test/online.mjs  # plays against the running server
npm run deploy:server # Cloudflare; pushing to main deploys the client to GitHub Pages
```

## Credits

Everything is CC0, apart from the typeface: [Tektur](https://fonts.google.com/specimen/Tektur), under the SIL Open Font License.

Models by [Quaternius](https://quaternius.com): [Universal Animation Library](https://quaternius.com/packs/universalanimationlibrary.html) (character and animations), [Sci-Fi Modular Guns](https://quaternius.com/packs/scifimodularguns.html), [Cyberpunk Game Kit](https://quaternius.com/packs/cyberpunkgamekit.html) (the rooftops).

Sounds from [OpenGameArt](https://opengameart.org):

- Kenney: [sci-fi sounds](https://opengameart.org/content/sci-fi-sounds), [interface sounds](https://opengameart.org/content/interface-sounds), [RPG sound effects](https://opengameart.org/content/50-rpg-sound-effects), [digital sound effects](https://opengameart.org/content/63-digital-sound-effects-lasers-phasers-space-etc)
- rubberduck: [sci-fi SFX](https://opengameart.org/content/50-cc0-sci-fi-sfx), [bangs](https://opengameart.org/content/25-cc0-bang-firework-sfx), [SFX](https://opengameart.org/content/100-cc0-sfx), [SFX 2](https://opengameart.org/content/100-cc0-sfx-2), [metal and wood](https://opengameart.org/content/100-cc0-metal-and-wood-sfx)
- SpringySpringo: [gun reloads](https://opengameart.org/content/gun-reload-sounds). bart: [heartbeat](https://opengameart.org/content/heartbeat-sounds). Fun Gi Development: [ambience](https://opengameart.org/content/sci-fi-ambience-sfx). HaelDB: [menu music](https://opengameart.org/content/loading-screen-loop)
