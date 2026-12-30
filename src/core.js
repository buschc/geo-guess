// GeoGuess: the game server. Runs as a Cloudflare Worker (src/worker.js) with a D1 database (env.DB).
// Started from bosettil's Self Geo Guessing; photos now come from Google Street View.
import { REGIONS, REGION_IDS, publicRegions } from "./places.js";

const ROUND_MS = 60_000;
const GRACE_MS = 5_000;        // network slack before a guess counts as late
const MIN_PLAYERS = 2;
const MAX_PLAYERS = 8;
const ROUND_CHOICES = [3, 5, 10];
const PERFECT_KM = 0.025;      // within 25 m: full 5,000 points
const MAX_FETCHES = 24;        // Google coverage checks per request (the Workers free plan allows 50 subrequests)

const CORS = {
  "access-control-allow-origin": "*",
  "access-control-allow-headers": "content-type, x-player-token",
  "access-control-allow-methods": "GET, POST, OPTIONS",
};

// ---------- database tables ----------
// Created on first use, so a fresh D1 database needs no setup step.
const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS groups (
    id TEXT PRIMARY KEY, name TEXT NOT NULL, tz TEXT NOT NULL, join_code TEXT NOT NULL UNIQUE,
    start_date TEXT NOT NULL, created_at REAL NOT NULL,
    players INTEGER NOT NULL DEFAULT 4,      -- how many people the session is for
    rounds INTEGER NOT NULL DEFAULT 5,       -- rounds per game, for games not started yet
    region TEXT NOT NULL DEFAULT 'world'     -- region, for games not started yet
  )`,
  `CREATE TABLE IF NOT EXISTS members (
    id TEXT PRIMARY KEY, group_id TEXT NOT NULL, name TEXT NOT NULL,
    token TEXT NOT NULL UNIQUE,              -- secret kept on the phone, no accounts
    color INTEGER NOT NULL, joined_date TEXT NOT NULL, created_at REAL NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS members_group ON members(group_id)`,
  // One row per game ("challenge"), fixing its rounds and region when it opens.
  `CREATE TABLE IF NOT EXISTS challenges (
    group_id TEXT NOT NULL, date TEXT NOT NULL, rounds INTEGER NOT NULL, region TEXT NOT NULL, created_at REAL NOT NULL,
    PRIMARY KEY (group_id, date)
  )`,
  // The answers. Never sent to a player before their own guess is saved.
  `CREATE TABLE IF NOT EXISTS rounds (
    group_id TEXT NOT NULL, date TEXT NOT NULL, idx INTEGER NOT NULL,
    image_id TEXT NOT NULL,                  -- Google panorama id, or "mock:<place>" for tests
    lat REAL NOT NULL, lng REAL NOT NULL, place TEXT NOT NULL, country TEXT NOT NULL,
    PRIMARY KEY (group_id, date, idx)
  )`,
  `CREATE TABLE IF NOT EXISTS guesses (
    member_id TEXT NOT NULL, group_id TEXT NOT NULL, date TEXT NOT NULL, idx INTEGER NOT NULL,
    started_at REAL NOT NULL,                -- ms, set by the server when the photo is first on screen
    guessed_at REAL,                         -- null while the round is open
    lat REAL, lng REAL,                      -- null: no pin placed
    distance_km REAL, points INTEGER, seconds REAL,
    PRIMARY KEY (member_id, date, idx)
  )`,
  `CREATE INDEX IF NOT EXISTS guesses_day ON guesses(group_id, date)`,
  // Games whose results are open to the whole session (everyone has finished).
  `CREATE TABLE IF NOT EXISTS days (
    group_id TEXT NOT NULL, date TEXT NOT NULL, revealed_at REAL NOT NULL, PRIMARY KEY (group_id, date)
  )`,
];
let schemaReady = null;
const ensureSchema = (env) => (schemaReady ||= env.DB.batch(SCHEMA.map((q) => env.DB.prepare(q))).catch((e) => { schemaReady = null; throw e; }));

// path: the part after "/api", e.g. "/state"
export async function handleApi(req, env, path) {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });
  let res;
  try {
    await ensureSchema(env);
    res = await route(req, env, new URL(req.url), path);
  } catch (e) {
    if (e instanceof HttpError) res = json({ error: e.message, code: e.code }, e.status);
    else { console.error(e); res = json({ error: "Something went wrong on the server." }, 500); }
  }
  res.headers.set("cache-control", "no-store");
  for (const [k, v] of Object.entries(CORS)) res.headers.set(k, v);
  return res;
}

class HttpError extends Error {
  constructor(status, message, code) { super(message); this.status = status; this.code = code; }
}
const json = (data, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json" } });

async function route(req, env, url, path) {
  const p = "/api" + path, m = req.method;
  if (p === "/api/groups" && m === "POST") return createGroup(req, env);
  if (p === "/api/join-info" && m === "GET") return joinInfo(env, url.searchParams.get("code"));
  if (p === "/api/join" && m === "POST") return join(req, env);
  const me = await auth(req, env);
  if (p === "/api/state" && m === "GET") return state(env, me);
  if (p === "/api/play" && m === "POST") return play(env, me);
  if (p === "/api/start" && m === "POST") return start(req, env, me);
  if (p === "/api/guess" && m === "POST") return guess(req, env, me);
  if (p === "/api/day" && m === "GET") return day(env, me, url.searchParams.get("date"));
  if (p === "/api/standings" && m === "GET") return standings(env, me);
  if (p === "/api/settings" && m === "POST") return setSettings(req, env, me);
  if (p === "/api/delete-group" && m === "POST") return deleteGroup(env, me);
  throw new HttpError(404, "Not found");
}

// ---------- helpers ----------
const rid = (bytes = 18) => {
  const a = crypto.getRandomValues(new Uint8Array(bytes));
  return btoa(String.fromCharCode(...a)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
};
const joinCode = () => {
  const abc = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  return [...crypto.getRandomValues(new Uint8Array(8))].map((b) => abc[b % abc.length]).join("");
};
export const todayIn = (tz, now = Date.now()) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
const validTz = (tz) => { try { todayIn(tz); return true; } catch { return false; } };
const cleanName = (s, max) => String(s ?? "").replace(/\s+/g, " ").trim().slice(0, max);
async function body(req) { try { return await req.json(); } catch { throw new HttpError(400, "Bad request"); } }

export function haversineKm(a, b, c, d) {
  const R = 6371.0088, r = Math.PI / 180;
  const x = Math.sin(((c - a) * r) / 2) ** 2 + Math.cos(a * r) * Math.cos(c * r) * Math.sin(((d - b) * r) / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(x)));
}
// Up to 5,000 points per round, falling with distance; the region's size sets how fast.
export const pointsFor = (km, sizeKm) =>
  km == null ? 0 : km <= PERFECT_KM ? 5000 : Math.round(5000 * Math.exp((-10 * km) / sizeKm));

const region = (id) => REGIONS[id] || REGIONS.world;
const clampPlayers = (n) => Math.max(MIN_PLAYERS, Math.min(MAX_PLAYERS, Math.round(Number(n)) || 0));
const validRounds = (n) => (ROUND_CHOICES.includes(Number(n)) ? Number(n) : null);
const validRegion = (id) => (REGION_IDS.includes(id) ? id : null);

async function auth(req, env) {
  const token = req.headers.get("x-player-token") || "";
  if (!token) throw new HttpError(401, "Not signed in");
  const me = await env.DB.prepare(
    `SELECT m.id, m.name, m.color, m.token, g.id AS group_id, g.name AS group_name, g.join_code, g.players, g.rounds, g.region,
            (SELECT m2.id FROM members m2 WHERE m2.group_id = g.id ORDER BY m2.created_at LIMIT 1) AS creator_id
     FROM members m JOIN groups g ON g.id = m.group_id WHERE m.token = ?`
  ).bind(token).first();
  if (!me) throw new HttpError(401, "This link is not valid any more");
  return me;
}

// ---------- sessions (stored as "groups") ----------
async function createGroup(req, env) {
  const b = await body(req);
  const groupName = cleanName(b.groupName, 40), name = cleanName(b.name, 20);
  const players = clampPlayers(b.players);
  const rounds = validRounds(b.rounds) || 5;
  const reg = validRegion(b.region) || "world";
  const tz = validTz(b.tz) ? b.tz : "UTC";
  if (!groupName || !name) throw new HttpError(400, "Pick a session name and your name.");
  const gid = rid(9), mid = rid(9), token = rid(24), code = joinCode(), now = Date.now(), today = todayIn(tz);
  await env.DB.batch([
    env.DB.prepare("INSERT INTO groups (id,name,tz,join_code,start_date,created_at,players,rounds,region) VALUES (?,?,?,?,?,?,?,?,?)")
      .bind(gid, groupName, tz, code, today, now, players, rounds, reg),
    env.DB.prepare("INSERT INTO members (id,group_id,name,token,color,joined_date,created_at) VALUES (?,?,?,?,?,?,?)")
      .bind(mid, gid, name, token, 0, today, now),
  ]);
  return json({ token, joinCode: code });
}

async function joinInfo(env, code) {
  const g = await env.DB.prepare("SELECT id, name, players, rounds, region FROM groups WHERE join_code = ?").bind(String(code || "").toUpperCase()).first();
  if (!g) throw new HttpError(404, "This invite link doesn't match any session.");
  const { results } = await env.DB.prepare("SELECT name FROM members WHERE group_id = ? ORDER BY created_at").bind(g.id).all();
  return json({ groupName: g.name, players: g.players, rounds: g.rounds, region: region(g.region).name,
    members: results.map((r) => r.name), full: results.length >= g.players });
}

async function join(req, env) {
  const b = await body(req);
  const name = cleanName(b.name, 20);
  if (!name) throw new HttpError(400, "Type your name.");
  const g = await env.DB.prepare("SELECT * FROM groups WHERE join_code = ?").bind(String(b.code || "").toUpperCase()).first();
  if (!g) throw new HttpError(404, "This invite link doesn't match any session.");
  const { results } = await env.DB.prepare("SELECT name, color FROM members WHERE group_id = ?").bind(g.id).all();
  if (results.length >= g.players) throw new HttpError(409, `This session is full (${g.players} players).`);
  if (results.some((r) => r.name.toLowerCase() === name.toLowerCase()))
    throw new HttpError(409, "Someone in this session already has that name. If it's you, open your own link instead.");
  const used = new Set(results.map((r) => r.color));
  let color = 0; while (used.has(color)) color++;
  const token = rid(24);
  await env.DB.prepare("INSERT INTO members (id,group_id,name,token,color,joined_date,created_at) VALUES (?,?,?,?,?,?,?)")
    .bind(rid(9), g.id, name, token, color, todayIn(g.tz), Date.now()).run();
  return json({ token });
}

// The creator can delete the whole session, for everyone: its places, guesses and players.
async function deleteGroup(env, me) {
  if (me.id !== me.creator_id) throw new HttpError(403, "Only the person who started the session can delete it for everyone.");
  const g = me.group_id;
  await env.DB.batch([
    ...["days", "guesses", "rounds", "challenges", "members"].map((t) => env.DB.prepare(`DELETE FROM ${t} WHERE group_id = ?`).bind(g)),
    env.DB.prepare("DELETE FROM groups WHERE id = ?").bind(g),
  ]);
  return json({ deleted: true });
}

// The creator can change the number of players (not below who has joined), and the rounds and
// region of games that haven't started yet. A game in progress keeps its own.
async function setSettings(req, env, me) {
  if (me.id !== me.creator_id) throw new HttpError(403, "Only the person who started the session can change this.");
  const b = await body(req);
  const out = {};
  if (b.players !== undefined) {
    const players = clampPlayers(b.players);
    const n = (await env.DB.prepare("SELECT CAST(COUNT(*) AS INTEGER) AS n FROM members WHERE group_id = ?").bind(me.group_id).first()).n;
    if (!players || players < n) throw new HttpError(400, `Pick between ${Math.max(n, MIN_PLAYERS)} and ${MAX_PLAYERS} players.`);
    out.players = players;
  }
  if (b.rounds !== undefined) { if (!validRounds(b.rounds)) throw new HttpError(400, "Pick 3, 5 or 10 rounds."); out.rounds = Number(b.rounds); }
  if (b.region !== undefined) { if (!validRegion(b.region)) throw new HttpError(400, "Unknown region."); out.region = b.region; }
  const keys = Object.keys(out);
  if (keys.length) await env.DB.prepare(`UPDATE groups SET ${keys.map((k) => `${k} = ?`).join(", ")} WHERE id = ?`).bind(...keys.map((k) => out[k]), me.group_id).run();
  return json(out);
}

// ---------- games ("challenges") ----------
// A session plays one game at a time. When every player has finished it, it is revealed and the
// next one opens. Games are stored under a key "0001", "0002", … (in the column named date).
const keyOf = (n) => String(n).padStart(4, "0");

async function loadGroup(env, me) {
  const [members, done, revealed, challenges] = await env.DB.batch([
    env.DB.prepare("SELECT id, name, color FROM members WHERE group_id = ? ORDER BY created_at").bind(me.group_id),
    env.DB.prepare("SELECT member_id, date, CAST(COUNT(*) AS INTEGER) AS n FROM guesses WHERE group_id = ? AND guessed_at IS NOT NULL GROUP BY member_id, date").bind(me.group_id),
    env.DB.prepare("SELECT date FROM days WHERE group_id = ? ORDER BY date").bind(me.group_id),
    env.DB.prepare("SELECT date, rounds, region FROM challenges WHERE group_id = ?").bind(me.group_id),
  ]);
  const settings = Object.fromEntries(challenges.results.map((c) => [c.date, { rounds: c.rounds, region: c.region }]));
  const settingsOf = (key) => settings[key] || { rounds: me.rounds, region: me.region };
  const finished = new Set(done.results.filter((r) => r.n >= settingsOf(r.date).rounds).map((r) => r.member_id + "|" + r.date));
  const g = { members: members.results, finished, revealed: revealed.results.map((r) => r.date), settingsOf };
  // The open game is the first one not yet revealed. Reveal it if everyone is done
  // (this also catches a lowered player count), then the next one opens.
  const firstOpen = () => { let n = 1; while (g.revealed.includes(keyOf(n))) n++; return keyOf(n); };
  let cur = firstOpen();
  while (settings[cur] && g.members.length >= me.players && g.members.every((m) => finished.has(m.id + "|" + cur))) {
    await env.DB.prepare("INSERT INTO days (group_id, date, revealed_at) VALUES (?,?,?) ON CONFLICT DO NOTHING").bind(me.group_id, cur, Date.now()).run();
    g.revealed.push(cur);
    g.revealed.sort();
    cur = firstOpen();
  }
  g.current = cur;
  return g;
}

function challengeInfo(me, g, key) {
  const revealed = g.revealed.includes(key);
  const s = g.settingsOf(key);
  return {
    date: key,
    number: Number(key),
    rounds: s.rounds,
    region: s.region,
    regionName: region(s.region).name,
    revealed,
    playedBy: g.members.filter((m) => g.finished.has(m.id + "|" + key)).map((m) => m.name),
    waitingOn: revealed ? [] : g.members.filter((m) => !g.finished.has(m.id + "|" + key)).map((m) => m.name),
    waitingToJoin: revealed ? 0 : Math.max(0, me.players - g.members.length),
    mine: g.finished.has(me.id + "|" + key) ? "done" : "todo",
  };
}

async function state(env, me) {
  const g = await loadGroup(env, me);
  return json({
    me: { name: me.name, color: me.color, creator: me.id === me.creator_id },
    group: { name: me.group_name, joinCode: me.join_code, players: me.players, rounds: me.rounds, region: me.region, regionName: region(me.region).name },
    members: g.members.map((m) => ({ name: m.name, color: m.color })),
    current: challengeInfo(me, g, g.current),
    history: g.revealed.slice().reverse().map((k) => challengeInfo(me, g, k)),
    regions: publicRegions(),
    roundChoices: ROUND_CHOICES,
    streetView: env.GOOGLE_SERVER_KEY ? "google" : "mock",
    roundSeconds: ROUND_MS / 1000,
  });
}

// Fixes a game's rounds and region the first time anyone plays it.
async function ensureChallenge(env, me, date) {
  await env.DB.prepare("INSERT INTO challenges (group_id, date, rounds, region, created_at) VALUES (?,?,?,?,?) ON CONFLICT DO NOTHING")
    .bind(me.group_id, date, me.rounds, me.region, Date.now()).run();
  return env.DB.prepare("SELECT rounds, region FROM challenges WHERE group_id = ? AND date = ?").bind(me.group_id, date).first();
}
async function challengeOf(env, me, date) {
  const c = await env.DB.prepare("SELECT rounds, region FROM challenges WHERE group_id = ? AND date = ?").bind(me.group_id, date).first();
  return c || { rounds: me.rounds, region: me.region };
}

// ---------- playing ----------
// Returns the round this player should see now, in the session's open game.
async function play(env, me) {
  const g = await loadGroup(env, me);
  const date = g.current;
  const ch = await ensureChallenge(env, me, date);
  const { results: rows } = await env.DB.prepare(
    "SELECT idx, started_at, guessed_at FROM guesses WHERE member_id = ? AND date = ? ORDER BY idx"
  ).bind(me.id, date).all();
  const timedOut = [];
  if (rows.filter((r) => r.guessed_at != null).length >= ch.rounds) return json({ caughtUp: true, timedOut });

  const rounds = await ensureDay(env, me, date, ch);
  if (rounds.length < ch.rounds) return json({ generating: true, found: rounds.length, total: ch.rounds, date });

  for (let idx = 0; idx < ch.rounds; idx++) {
    const row = rows.find((r) => r.idx === idx);
    if (row && row.guessed_at != null) continue;
    if (row && Date.now() - row.started_at > ROUND_MS + GRACE_MS) {
      await finishGuess(env, me, date, idx, row.started_at, null, null, rounds[idx], ch); // closed the app and ran out of time
      timedOut.push(idx + 1);
      continue;
    }
    return json({
      date,
      number: Number(date),
      idx,
      rounds: ch.rounds,
      region: ch.region,
      bounds: region(ch.region).bounds,
      imageId: rounds[idx].image_id,
      startedAt: row ? row.started_at : null,
      remainingMs: row ? Math.max(0, ROUND_MS - (Date.now() - row.started_at)) : ROUND_MS,
      timedOut,
      mock: rounds[idx].image_id.startsWith("mock:"),
    });
  }
  return json({ caughtUp: true, timedOut });
}

// The clock starts when the panorama is on screen. Calling again never restarts it.
async function start(req, env, me) {
  const { date, idx } = await body(req);
  await requireRound(env, me, date, idx);
  await env.DB.prepare("INSERT INTO guesses (member_id, group_id, date, idx, started_at) VALUES (?,?,?,?,?) ON CONFLICT DO NOTHING")
    .bind(me.id, me.group_id, date, idx, Date.now()).run();
  const row = await env.DB.prepare("SELECT started_at FROM guesses WHERE member_id=? AND date=? AND idx=?").bind(me.id, date, idx).first();
  return json({ startedAt: row.started_at, remainingMs: Math.max(0, ROUND_MS - (Date.now() - row.started_at)) });
}

async function requireRound(env, me, date, idx) {
  const r = await env.DB.prepare("SELECT * FROM rounds WHERE group_id=? AND date=? AND idx=?").bind(me.group_id, date, idx).first();
  if (!r) throw new HttpError(404, "No such round");
  return r;
}

async function guess(req, env, me) {
  const b = await body(req);
  const round = await requireRound(env, me, b.date, b.idx);
  const ch = await challengeOf(env, me, b.date);
  const row = await env.DB.prepare("SELECT * FROM guesses WHERE member_id=? AND date=? AND idx=?").bind(me.id, b.date, b.idx).first();
  if (!row) throw new HttpError(409, "This round hasn't started.");
  if (row.guessed_at == null) {
    const ok = Number.isFinite(b.lat) && Number.isFinite(b.lng) && Math.abs(b.lat) <= 90;
    const late = Date.now() - row.started_at > ROUND_MS + GRACE_MS;
    const lng = ok ? ((((b.lng + 180) % 360) + 360) % 360) - 180 : null;
    await finishGuess(env, me, b.date, b.idx, row.started_at, ok && !late ? b.lat : null, ok && !late ? lng : null, round, ch);
  }
  return json(await roundResult(env, me, b.date, b.idx, round, ch)); // already saved: same answer again
}

async function finishGuess(env, me, date, idx, startedAt, lat, lng, round, ch) {
  const now = Date.now();
  const km = lat == null ? null : haversineKm(lat, lng, round.lat, round.lng);
  const seconds = Math.min(ROUND_MS, now - startedAt) / 1000;
  await env.DB.prepare(
    "UPDATE guesses SET guessed_at=?, lat=?, lng=?, distance_km=?, points=?, seconds=? WHERE member_id=? AND date=? AND idx=? AND guessed_at IS NULL"
  ).bind(now, lat, lng, km, pointsFor(km, region(ch.region).size), seconds, me.id, date, idx).run();
}

// The other players' pins for one round: everyone who has guessed it so far, plus who is still to guess.
// Only ever sent to a player after their own guess for that round, so nobody sees pins before guessing.
async function othersSoFar(env, me, date, idx) {
  const [{ results: members }, { results: guesses }] = await env.DB.batch([
    env.DB.prepare("SELECT id, name FROM members WHERE group_id = ? ORDER BY created_at").bind(me.group_id),
    env.DB.prepare(
      `SELECT g.member_id, g.lat, g.lng, g.distance_km, g.points, g.seconds, m.name, m.color
       FROM guesses g JOIN members m ON m.id = g.member_id
       WHERE g.group_id = ? AND g.date = ? AND g.idx = ? AND g.guessed_at IS NOT NULL`
    ).bind(me.group_id, date, idx),
  ]);
  const done = new Set(guesses.map((x) => x.member_id));
  return {
    others: guesses.filter((x) => x.member_id !== me.id).map(({ member_id: _id, ...x }) => x),
    pending: members.filter((m) => !done.has(m.id)).map((m) => m.name),
    notJoined: Math.max(0, me.players - members.length),
  };
}

async function roundResult(env, me, date, idx, round, ch) {
  const row = await env.DB.prepare("SELECT * FROM guesses WHERE member_id=? AND date=? AND idx=?").bind(me.id, date, idx).first();
  const { results } = await env.DB.prepare(
    "SELECT points, seconds FROM guesses WHERE member_id=? AND date=? AND guessed_at IS NOT NULL"
  ).bind(me.id, date).all();
  return {
    date, idx, number: Number(date), rounds: ch.rounds,
    answer: { lat: round.lat, lng: round.lng, place: round.place, imageId: round.image_id },
    pin: row.lat == null ? null : { lat: row.lat, lng: row.lng },
    distanceKm: row.distance_km, points: row.points, seconds: row.seconds,
    ...(await othersSoFar(env, me, date, idx)), // others: pins so far; pending: who still has to guess
    dayDone: results.length >= ch.rounds,
    dayTotal: results.reduce((s, r) => s + r.points, 0),
  };
}

// ---------- results ----------
async function day(env, me, date) {
  if (!/^\d{4}$/.test(date || "")) throw new HttpError(400, "Bad game");
  const g = await loadGroup(env, me);
  if (date > g.current) throw new HttpError(404, "This game hasn't started yet.");
  const info = challengeInfo(me, g, date);
  const [{ results: rounds }, { results: guesses }] = await env.DB.batch([
    env.DB.prepare("SELECT idx, image_id, lat, lng, place FROM rounds WHERE group_id=? AND date=? ORDER BY idx").bind(me.group_id, date),
    env.DB.prepare(
      `SELECT g.idx, g.lat, g.lng, g.distance_km, g.points, g.seconds, m.name, m.color, CASE WHEN m.id = ? THEN 1 ELSE 0 END AS me
       FROM guesses g JOIN members m ON m.id = g.member_id
       WHERE g.group_id=? AND g.date=? AND g.guessed_at IS NOT NULL ORDER BY g.idx`
    ).bind(me.id, me.group_id, date),
  ]);
  // Before the reveal: the rounds you have guessed, with everyone's pins on them so far.
  const mine = guesses.filter((x) => x.me);
  const known = new Set(mine.map((x) => x.idx));
  const visible = info.revealed ? guesses : guesses.filter((x) => known.has(x.idx));
  const board = {};
  for (const x of info.revealed ? guesses : mine) {
    const b = (board[x.name] ||= { name: x.name, color: x.color, total: 0, seconds: 0, rounds: [] });
    b.total += x.points; b.seconds += x.seconds; b.rounds[x.idx] = x.points;
  }
  return json({
    ...info,
    roundCount: info.rounds, // "rounds" below is the list of places
    bounds: region(info.region).bounds,
    nextOpen: info.revealed && g.current > date, // the next game is ready to play
    rounds: rounds.filter((r) => info.revealed || known.has(r.idx)).map((r) => ({ idx: r.idx, lat: r.lat, lng: r.lng, place: r.place, imageId: r.image_id })),
    guesses: visible.map(({ me: _m, ...x }) => x),
    board: Object.values(board).sort((a, b) => b.total - a.total || a.seconds - b.seconds),
  });
}

async function standings(env, me) {
  await loadGroup(env, me); // makes sure a just-finished game counts
  const { results } = await env.DB.prepare(
    `SELECT g.date, m.name, m.color, CAST(SUM(g.points) AS INTEGER) AS total, CAST(SUM(g.seconds) AS REAL) AS seconds
     FROM guesses g JOIN members m ON m.id = g.member_id JOIN days d ON d.group_id = g.group_id AND d.date = g.date
     WHERE g.group_id = ? AND g.guessed_at IS NOT NULL GROUP BY g.date, m.id`
  ).bind(me.group_id).all();
  const byKey = {};
  for (const r of results) (byKey[r.date] ||= []).push(r);
  const table = {};
  for (const rows of Object.values(byKey)) {
    rows.sort((a, b) => b.total - a.total || a.seconds - b.seconds);
    rows.forEach((r, i) => {
      const t = (table[r.name] ||= { name: r.name, color: r.color, total: 0, wins: 0, played: 0, best: 0 });
      t.total += r.total; t.played++; t.best = Math.max(t.best, r.total);
      if (i === 0 && rows.length > 1) t.wins++;
    });
  }
  for (const t of Object.values(table)) t.average = Math.round(t.total / t.played);
  return json({ challenges: Object.keys(byKey).length, table: Object.values(table).sort((a, b) => b.wins - a.wins || b.total - a.total) });
}

// ---------- the picker ----------
// Picks a game's places from official Google Street View panoramas inside its region: different
// countries first, then any seed far enough from the places already picked. Runs the first time
// anyone needs the game; if Google is slow to find coverage, it saves what it has and the page asks again.
async function ensureDay(env, me, date, ch) {
  const load = async () =>
    (await env.DB.prepare("SELECT * FROM rounds WHERE group_id=? AND date=? ORDER BY idx").bind(me.group_id, date).all()).results;
  let rounds = await load();
  if (rounds.length >= ch.rounds) return rounds;
  const reg = region(ch.region);
  const mock = !env.GOOGLE_SERVER_KEY;
  const picked = rounds.map((r) => ({ lat: r.lat, lng: r.lng, country: r.country }));
  const failedSeeds = new Set();
  const farEnough = (lat, lng) => picked.every((p) => haversineKm(lat, lng, p.lat, p.lng) >= reg.minKm);
  const fresh = [];
  let fetches = 0;
  while (picked.length < ch.rounds && fetches < MAX_FETCHES) {
    const used = new Set(picked.map((p) => p.country));
    const open = reg.seeds.filter((s) => !failedSeeds.has(s[0]) && farEnough(s[2], s[3]));
    const pool = open.filter((s) => !used.has(s[1])).length ? open.filter((s) => !used.has(s[1])) : open;
    if (!pool.length) break;
    const seed = pool[Math.floor(Math.random() * pool.length)];
    const [name, country, lat0, lng0] = seed;
    const lat = lat0 + (Math.random() - 0.5) * 2 * reg.jitter;
    const lng = lng0 + ((Math.random() - 0.5) * 2 * reg.jitter) / Math.max(0.2, Math.cos((lat0 * Math.PI) / 180));
    let found;
    if (mock) found = { id: `mock:${name}`, lat, lng };
    else { fetches++; found = await findPano(env.GOOGLE_SERVER_KEY, lat, lng, reg.radius); }
    if (!found || !farEnough(found.lat, found.lng)) { failedSeeds.add(name); continue; }
    const km = haversineKm(lat0, lng0, found.lat, found.lng);
    const place = km < 8 ? `${name}, ${country}` : `${Math.round(km)} km from ${name}, ${country}`;
    picked.push({ lat: found.lat, lng: found.lng, country });
    fresh.push({ idx: picked.length - 1, ...found, place, country });
  }
  if (fresh.length) {
    await env.DB.batch(fresh.map((f) =>
      env.DB.prepare("INSERT INTO rounds (group_id,date,idx,image_id,lat,lng,place,country) VALUES (?,?,?,?,?,?,?,?) ON CONFLICT DO NOTHING")
        .bind(me.group_id, date, f.idx, f.id, f.lat, f.lng, f.place, f.country)));
    rounds = await load(); // another player may have filled some at the same moment
  }
  return rounds;
}

// Asks Google for the nearest official outdoor panorama. The metadata check costs nothing.
async function findPano(key, lat, lng, radius) {
  const url = `https://maps.googleapis.com/maps/api/streetview/metadata?location=${lat.toFixed(5)},${lng.toFixed(5)}&radius=${radius}&source=outdoor&key=${encodeURIComponent(key)}`;
  let data;
  try {
    const res = await fetch(url);
    data = await res.json();
  } catch (e) { console.log("streetview metadata error", e); return null; }
  if (data.status === "REQUEST_DENIED" || data.status === "OVER_QUERY_LIMIT" || data.status === "OVER_DAILY_LIMIT") {
    console.log("streetview metadata", data.status, data.error_message);
    throw new HttpError(503, "Google Street View is unavailable right now: the server's Google key was refused.", "streetview");
  }
  if (data.status !== "OK" || !data.pano_id || !data.location) return null;
  if (!/google/i.test(data.copyright || "")) return null; // skip photos uploaded by users
  return { id: data.pano_id, lat: data.location.lat, lng: data.location.lng };
}
