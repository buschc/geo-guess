// GeoGuess on Cloudflare: serves the page from public/ and the game server under /api/.
// The D1 database is bound as env.DB; the Google server key is the secret GOOGLE_SERVER_KEY.
import { handleApi } from "./core.js";

export default {
  async fetch(req, env) {
    const { pathname } = new URL(req.url);
    if (pathname.startsWith("/api/")) return handleApi(req, env, pathname.slice(4));
    return env.ASSETS.fetch(req);
  },
};
