# Toon Shooter

A cartoon third-person arena shooter for the browser. Free-for-all, team deathmatch and co-op survival, online or offline against bots.

**Play:** https://anaydbcp.github.io/toon-shooter/

## How it works

- `shared/` is the whole simulation: movement, weapons, collision, bots and rules. The server runs it to decide, the browser runs the same code to predict your own fighter and to host offline matches.
- `server/` is a Cloudflare Worker. Each room is one Durable Object ticking 20 times a second. Shots are checked against where targets were on the shooter's screen.
- `src/` is the three.js client.
- `tools/build-assets.mjs` turns the raw model pack into `public/models` and measures collision boxes from the meshes.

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

Models: [Toon Shooter Game Kit](https://quaternius.com/packs/toonshootergamekit.html) by Quaternius, CC0.
