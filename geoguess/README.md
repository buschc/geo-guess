# GeoGuess

A Google Street View guessing game for friends. Each game is a few random Street View places inside a region the session picked (World, Europe, Switzerland, Germany/Austria/Switzerland, USA, Asia), 3, 5 or 10 per game, 60 seconds per place. Everyone in a session plays when it suits them. After each round you see the other players' pins if all of them have already guessed it; otherwise everyone's pins, the ranking and a map of all places open once every player has finished, and the next game starts.

Started from [bosettil/self-geo-guessing](https://github.com/bosettil/self-geo-guessing); photos now come from Google Street View and everything runs on one Cloudflare Worker.

## Parts

- `public/` – the phone page (plain HTML, CSS, JS; Leaflet is copied into `public/vendor/`). `public/config.js` holds the Google **browser** key.
- `src/worker.js` – the Cloudflare Worker: serves `public/` and the game server under `/api/`.
- `src/core.js` – the game rules: sessions and invite links, settings, the place picker, the 60-second clock, scoring, the reveal rules. It creates its database tables itself on first use.
- `src/places.js` – the regions and the seed towns the picker searches around.
- `wrangler.jsonc` – the Worker's settings. The D1 database `geoguess` is created by Cloudflare on the first deploy.

## Set up (websites only, once)

1. **Google Cloud** (Google Maps Platform):
   - Enable the **Maps JavaScript API** and the **Street View Static API**.
   - Browser key (in `public/config.js`): application restriction *Websites* with `https://geoguess.<your-subdomain>.workers.dev/*` and `http://localhost/*`; API restriction *Maps JavaScript API* only.
   - Server key: application restriction *None*; API restriction *Street View Static API* only. Never put it in the code.
2. **Cloudflare**: Workers & Pages → Create → Import a repository → pick this repository → Deploy. Keep the default deploy command (`npx wrangler deploy`).
3. In the new Worker: Settings → Variables and Secrets → add a **secret** `GOOGLE_SERVER_KEY` with the server key. Deploy again (or push any change).
4. Open the Worker's `….workers.dev` address and create a session.

Every push to `main` deploys automatically.

## Try it on your computer

```
npm install
npm run dev
```

Open http://localhost:8787. Without `GOOGLE_SERVER_KEY` the rounds use placeholder pictures that say where the answer is. To use real places locally, put `GOOGLE_SERVER_KEY=...` in a file named `.dev.vars`.

## Rules in the code

Points = 5000 × e^(−10 × km / size), full 5,000 within 25 m; `size` is the region's extent (World 14,917 km, Europe 5,500, Switzerland 410, DACH 1,200, USA 5,000, Asia 9,000), set in `src/places.js`. Equal points go to the faster player. The creator sets how many players a session is for (2 to 8; can be raised later, not below who joined), and the region and rounds for games that haven't started yet. A round's answer is only sent after your guess is saved; other players' pins only once everyone has guessed that round.

## Costs

Free at friends-group scale. Google: each Street View viewer created is one billable load (5,000 free per month after the free trial; the game reuses one viewer per visit). The server's coverage check is free. Cloudflare's free plan: 100,000 requests and 5 million database rows read per day; going over stops the game until midnight UTC, it never charges.

If Google refuses the key (trial over, quota used up), the game says "Street View is unavailable" instead of showing a blank screen; no clock starts.

Street View imagery © Google. Map © OpenStreetMap contributors.
