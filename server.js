'use strict';
/*
 * Friend or Faux — the server.
 * A bluffing party game. Sixteen words go up on a card. Everyone at the table is told which one
 * is the secret word, except one player: the Chameleon. Each player gives a one-word clue, then
 * the table votes on who was faking it. A Chameleon who is caught can still steal a point by
 * naming the secret word.
 *
 * It needs three at the table, so with only one or two real players, bots sit down to fill it.
 * Bots give clues, vote and can be the Chameleon (see bots.js).
 *
 * One process holds every room in memory. A room is started either by the TV page (TV + phones)
 * or by a phone (phones only), others join with a 4-letter code, and the server is the single
 * source of truth: it deals the card, picks the Chameleon, counts the votes, keeps score, and
 * pushes a fresh snapshot to every screen after each change. A phone is only ever sent what its
 * own player is allowed to know.
 *
 * Built the same way as the other Game Night games: /, /tv, /?code=ABCD, /health, /version,
 * /uptime, /qr.svg, automatic reconnect, and a sealed backup that the TV and every phone hold and
 * hand back after a restart.
 */
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const zlib = require('zlib');
const { WebSocketServer } = require('ws');
const Ended = require('./ended-rooms.js');   // ending a room from the Game Night hub
const QRCode = require('qrcode');
const Rules = require('./rules');
const Deck = require('./deck');
const Bots = require('./bots');
const Profiles = require('./profiles');

const PORT = process.env.PORT || 3000;
const PUB = __dirname;
const FONTS = ['shrikhand.woff2', 'figtree-400.woff2', 'figtree-500.woff2', 'figtree-700.woff2', 'figtree-800.woff2'];
const PAGES = ['index.html', 'tv.html', 'common.js', 'ended.js', 'guide.js', 'rules.js', 'style.css'];
const PAGE_FILES = new Set(PAGES.concat(FONTS, ['icon.svg']));
const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.woff2': 'font/woff2'
};

// A fingerprint of the pages as they are right now, so a screen left open across an update reloads itself.
const BUILD = (() => {
  const h = crypto.createHash('sha1');
  for (const f of PAGES) { try { h.update(fs.readFileSync(path.join(PUB, f))); } catch (e) { /* missing file */ } }
  return h.digest('hex').slice(0, 12);
})();

const SPEED = Number(process.env.SPEED_UP) || 1;       // tests run the clocks faster
const REVEAL_CAUGHT_MS = 2600;                         // the reveal plays out before anyone can move on
const REVEAL_ESCAPE_MS = 5200;                         // longer when the table accused the wrong player: two beats
const CAPTAIN_GRACE_MS = 20000;                        // a host whose phone blinks off keeps the job this long
const BOT_CLUE_MS = [2500, 7000];                      // how long a bot "thinks" before each thing it does
const BOT_VOTE_MS = [3500, 9000];
const BOT_TIE_MS = [2500, 4000];
const BOT_GUESS_MS = [3500, 5500];
const BOT_NAMES = ['Mango', 'Fern', 'Ziggy', 'Biscuit', 'Pixel', 'Tango', 'Clover', 'Noodle', 'Pebble', 'Waffles'];
const ROOM_IDLE_MS = 6 * 60 * 60 * 1000;
const BOOT = Date.now();
const BACKUP_DELAY_MS = 150;
const BACKUP_MAX = 300 * 1024;
const BACKUP_KEY = (() => {
  let seed = process.env.BACKUP_KEY || process.env.RENDER_SERVICE_ID;
  if (!seed) {
    const file = path.join(__dirname, '.backup-key');
    try { seed = fs.readFileSync(file, 'utf8').trim(); } catch (e) { /* first run */ }
    if (!seed) {
      seed = crypto.randomBytes(32).toString('hex');
      try { fs.writeFileSync(file, seed + '\n', { mode: 0o600 }); } catch (e) { /* read-only disk */ }
    }
  }
  return crypto.createHash('sha256').update('friend-or-faux room backup|' + seed).digest();
})();

const rooms = new Map();

// Admin controls on a phone are unlocked with a PIN. It is set on the server (Render: Environment,
// ADMIN_PIN) and never written into the code. With no ADMIN_PIN set, the admin panel stays locked.
const ADMIN_PIN_HASH = process.env.ADMIN_PIN ? crypto.createHash('sha256').update(String(process.env.ADMIN_PIN).trim()).digest() : null;
const PIN_TRIES = 5, PIN_LOCK_MS = 60 * 1000, ROOM_PIN_TRIES = 20, ROOM_PIN_LOCK_MS = 10 * 60 * 1000;
function pinMatches(pin) {
  if (!ADMIN_PIN_HASH) return false;
  const h = crypto.createHash('sha256').update(String(pin == null ? '' : pin).trim()).digest();
  return crypto.timingSafeEqual(h, ADMIN_PIN_HASH);
}

/* ------------------------------------------------------------------ http */

const server = http.createServer((req, res) => {
  let u, p;
  try { u = new URL(req.url, 'http://localhost'); p = decodeURIComponent(u.pathname); } catch (e) { res.writeHead(400); return res.end(); }
  if (p === '/health') { res.writeHead(200, { 'content-type': 'text/plain' }); return res.end('ok'); }
  if (p === '/rooms') return listRooms(req, res);
  if (Ended.http(req, res, p, rooms, wss)) return;
  if (p === '/version') { res.writeHead(200, { 'content-type': 'text/plain', 'cache-control': 'no-store' }); return res.end(BUILD); }
  if (p === '/uptime') {
    res.writeHead(200, { 'content-type': 'text/plain', 'cache-control': 'no-store' });
    return res.end('started ' + new Date(BOOT).toISOString() + ' · up ' + Math.round((Date.now() - BOOT) / 1000) + 's');
  }
  if (p === '/qr.svg') {
    const text = (u.searchParams.get('u') || '').slice(0, 300);
    return QRCode.toString(text || ' ', { type: 'svg', margin: 1, errorCorrectionLevel: 'L' }, (err, svg) => {
      if (err) { res.writeHead(500); return res.end(); }
      res.writeHead(200, { 'content-type': 'image/svg+xml', 'cache-control': 'public, max-age=3600' });
      res.end(svg);
    });
  }
  if (p === '/') p = '/index.html';
  if (p === '/tv') p = '/tv.html';
  const rel = p.replace(/^\/+/, '');
  if (!PAGE_FILES.has(rel)) { res.writeHead(404, { 'content-type': 'text/plain' }); return res.end('Not found'); }
  fs.readFile(path.join(PUB, rel), (err, data) => {
    if (err) { res.writeHead(404, { 'content-type': 'text/plain' }); return res.end('Not found'); }
    const ext = path.extname(rel);
    if (ext === '.html') data = Buffer.from(String(data).replace('<html lang="en">', '<html lang="en" data-build="' + BUILD + '">'));
    res.writeHead(200, { 'content-type': MIME[ext] || 'application/octet-stream', 'cache-control': ext === '.woff2' ? 'public, max-age=604800' : 'no-cache' });
    res.end(data);
  });
});

/* --------------------------------------------------------------- helpers */

const rid = (n = 12) => crypto.randomBytes(n).toString('base64url');
const rand = () => crypto.randomInt(1 << 30) / (1 << 30);
function shuffle(a) {
  for (let i = a.length - 1; i > 0; i--) { const j = crypto.randomInt(i + 1); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
// Every room code starts with this game's own letter, so the Game Night hub can tell from a code
// alone which game it belongs to (and wake only that one). The other three letters are random.
const CODE_LETTER = 'X';
function makeCode() {
  const letters = 'BCDFGHJKLMNPQRSTVWXZ'; // no vowels: no accidental words
  for (;;) {
    let c = CODE_LETTER;
    for (let i = 1; i < 4; i++) c += letters[crypto.randomInt(letters.length)];
    if (!rooms.has(c) && !Ended.has(c)) return c;
  }
}

// GET /rooms: the rooms open right now, for the hub's "Join a game" button. Only the codes, how
// many people are in and whether the game has started. No names, nothing else.
const HUB = 'https://friendgamenight.onrender.com';
const LIST_IDLE_MS = 45 * 60 * 1000;
function listRooms(req, res) {
  const now = Date.now(), list = [];
  for (const [code, room] of rooms) {
    if (now - (room.touched || 0) > LIST_IDLE_MS) continue;
    // Count only phones connected right now, and leave off a room nobody has open (no phone, no TV),
    // so the hub never offers a game everyone has walked away from.
    let players = 0;
    if (room.players && typeof room.players.values === 'function') for (const pl of room.players.values()) if (pl && !pl.bot && pl.connected) players++;
    const screens = room.displays || room.tvs;
    if (!players && !(screens && screens.size)) continue;
    list.push({ code, players, started: !!room.game, idle: Math.max(0, Math.round((now - (room.touched || now)) / 60000)) });
  }
  list.sort((a, b) => a.idle - b.idle);
  const origin = req.headers.origin === HUB ? HUB : null;
  const head = { 'content-type': 'application/json', 'cache-control': 'no-store', vary: 'Origin' };
  if (origin) head['access-control-allow-origin'] = origin;
  res.writeHead(200, head);
  res.end(JSON.stringify({ game: 'faux', letter: CODE_LETTER, rooms: list.slice(0, 12) }));
}
function clean(s, max) { return String(s == null ? '' : s).replace(/[\u0000-\u001f\u007f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max); }
function send(ws, msg) { if (ws && ws.readyState === 1) ws.send(JSON.stringify(msg)); }
const ms = n => Math.max(20, Math.round(n / SPEED));
const between = range => ms(range[0] + rand() * (range[1] - range[0]));

/* ----------------------------------------------------------------- rooms */

function newRoom(hostKind) {
  const room = {
    code: makeCode(), adminToken: rid(18), hostKind: hostKind || 'tv', touched: Date.now(),
    settings: Object.assign({}, Rules.DEFAULTS, { botLevels: cleanLevels() }),
    players: new Map(), captainId: null, game: null, used: [], pile: [], blocked: [], pinFails: [],
    tvs: new Set(), timer: null, botTimers: [], backupTimer: null
  };
  rooms.set(room.code, room);
  return room;
}
const byJoin = (a, b) => a.joinedAt - b.joinedAt;
function everyone(room) { return [...room.players.values()].sort(byJoin); }
function pickCaptain(room) {
  const cur = room.players.get(room.captainId);
  if (cur && (cur.connected || Date.now() - (cur.offAt || 0) < ms(CAPTAIN_GRACE_MS))) return;
  const next = everyone(room).filter(p => p.connected)[0];
  if (next) room.captainId = next.id;
}
function clearTimer(room) { if (room.timer) { clearTimeout(room.timer); room.timer = null; } }
function arm(room, delay, fn) {
  clearTimer(room);
  room.timer = setTimeout(() => { room.timer = null; try { fn(); } catch (e) { console.error('timer error', e); } }, delay);
}
function clearBots(room) { for (const t of room.botTimers) clearTimeout(t); room.botTimers = []; }
function stopClocks(room) { clearTimer(room); clearBots(room); }
function fx(room, k, extra) {
  const msg = Object.assign({ t: 'fx', k }, extra || {});
  for (const ws of room.tvs) send(ws, msg);
  for (const p of room.players.values()) send(p.ws, msg);
}
const freshStats = () => ({ cham: 0, escapes: 0, named: 0, right: 0, wrong: 0, framed: 0 });

/* ------------------------------------------------------------------ game */

function plan(room) {
  const humans = room.players.size;
  return { bots: Rules.botCount(room.settings.bots, humans), clues: Rules.clueMode(room.settings, humans) };
}
function canStart(room) {
  const humans = room.players.size;
  if (!humans) return 'Waiting for players.';
  if (humans + plan(room).bots < Rules.MIN_SEATS) return 'You need three at the table. Turn the bots on, or wait for more players.';
  return '';
}
// The pile of cards still to come. A room does not see a card twice until it has been through the whole deck.
function buildPile(room) {
  const dark = room.settings.rating === 'dark';
  const pool = dark ? Deck.ALL : Deck.family;
  const used = new Set(room.used);
  let fresh = pool.filter(c => !used.has(c.id));
  if (fresh.length < 2) { room.used = []; fresh = pool.slice(); }
  if (!dark) { room.pile = shuffle(fresh.map(c => c.id)); return; }
  // After Dark: spicy cards and regular cards take turns for as long as the spicy ones last.
  const d = shuffle(fresh.filter(c => c.rating === 'dark').map(c => c.id)), f = shuffle(fresh.filter(c => c.rating !== 'dark').map(c => c.id));
  const out = [];
  while (d.length || f.length) { if (d.length) out.push(d.shift()); if (f.length) out.push(f.shift()); }
  room.pile = out;
}
function drawCard(room) {
  if (!room.pile.length) buildPile(room);
  const id = room.pile.shift();
  room.used.push(id);
  return id;
}
const isBot = (g, id) => g.bots.some(b => b.id === id);
function nameOf(room, id) {
  const p = room.players.get(id);
  if (p) return p.name;
  return (room.game && room.game.names[id]) || '';
}
// Everyone at the table: the real players in the order they joined, then the bots.
function seatIds(room) { return everyone(room).map(p => p.id).concat(room.game.bots.map(b => b.id)); }
function dealIn(g, id, name) {
  if (g.scores[id] == null) g.scores[id] = 0;
  if (!g.stats[id]) g.stats[id] = freshStats();
  g.names[id] = name;
}
function roleOf(g, p) {
  const r = g.round;
  if (!r || !r.seats.includes(p.id)) return 'watch';
  return r.chameleon === p.id ? 'cham' : 'in';
}

// Bot difficulty, set per bot seat in the lobby: 1 Rookie, 2 Easy, 3 Normal (the old bots), 4 Hard, 5 Expert.
const BOT_LEVEL_DEFAULT = 3;
const botLevel = v => { const n = Math.round(Number(v)); return n >= 1 && n <= 5 ? n : BOT_LEVEL_DEFAULT; };
const cleanLevels = a => [0, 1, 2].map(i => botLevel(Array.isArray(a) ? a[i] : null));
const botLevelAt = (room, i) => cleanLevels(room.settings.botLevels)[i];
const levelOf = (g, id) => { const b = g.bots.find(x => x.id === id); return botLevel(b && b.level); };
function startGame(room) {
  const humans = everyone(room), p = plan(room);
  buildPile(room);
  const taken = new Set(humans.map(h => h.name.toLowerCase()));
  const names = shuffle(BOT_NAMES.filter(n => !taken.has(n.toLowerCase()))).slice(0, p.bots);
  const g = room.game = {
    phase: 'clue', n: 0, target: room.settings.target, rating: room.settings.rating, clues: p.clues, clock: p.clues === 'typed' ? room.settings.clock : 0,
    bots: names.map((name, i) => ({ id: 'bot' + (i + 1), name, level: botLevelAt(room, i) })), scores: {}, stats: {}, names: {},
    dealerAt: crypto.randomInt(64), round: null, history: [], tiebreak: false, winners: null, awards: null
  };
  for (const h of humans) dealIn(g, h.id, h.name);
  for (const b of g.bots) dealIn(g, b.id, b.name);
  fx(room, 'start');
  deal(room);
}
// Deal a round: a new card, a secret word on it, and one seat picked to be the Chameleon.
function deal(room, sameNumber) {
  const g = room.game;
  stopClocks(room);
  const seats = seatIds(room);
  if (seats.length < Rules.MIN_SEATS || !room.players.size) {       // too few left at the table to play on
    room.game = null;
    fx(room, 'short');
    return;
  }
  for (const p of room.players.values()) dealIn(g, p.id, p.name);
  if (!sameNumber) { g.n++; g.dealerAt++; }
  const at = g.dealerAt % seats.length;
  const order = seats.slice(at).concat(seats.slice(0, at));           // the dealer goes first, then around the table
  g.phase = 'clue';
  g.round = {
    seats, order, dealer: order[0], chameleon: seats[crypto.randomInt(seats.length)], card: drawCard(room), word: crypto.randomInt(Deck.WORDS),
    turn: 0, clues: {}, shown: false, clueEndsAt: g.clock ? Date.now() + ms(g.clock * 1000) : 0,
    votes: {}, tied: null, tieBy: '', accused: null, caught: false, guesses: [], guessesLeft: Rules.guessesFor(seats.length),
    result: null, revealedAt: 0
  };
  if (g.clock) arm(room, ms(g.clock * 1000), () => { closeClues(room); });
  fx(room, 'deal');
  nudgeBots(room);
}
// Every clue is in (or the host, or the clock, called time): turn them all over together and open the vote.
function closeClues(room) {
  const g = room.game, r = g.round;
  clearTimer(room);
  r.shown = true; r.clueEndsAt = 0;
  g.phase = 'vote';
  fx(room, 'clues');
  nudgeBots(room);
  changed(room);
}
function cluesIn(g) {
  const r = g.round;
  return g.clues === 'typed' ? r.seats.every(id => r.clues[id] != null) : r.turn >= r.order.length;
}
// Count the votes. A tie is settled by the dealer: by the vote they already cast if it was for one of the tied seats, otherwise they choose.
function closeVote(room) {
  const g = room.game, r = g.round;
  const t = Rules.tally(r.votes, r.seats);
  if (!t.top.length) return accuse(room, null);                       // nobody voted at all: nobody is accused
  if (t.top.length === 1) return accuse(room, t.top[0]);
  const dealers = r.votes[r.dealer];
  if (dealers && t.top.includes(dealers)) { r.tieBy = nameOf(room, r.dealer); return accuse(room, dealers); }
  r.tied = t.top;
  g.phase = 'tie';
  fx(room, 'tie');
  nudgeBots(room);
  changed(room);
}
function accuse(room, id) {
  const g = room.game, r = g.round;
  clearBots(room);
  r.accused = id; r.tied = r.tied || null;
  r.caught = id != null && id === r.chameleon;
  if (!r.caught) return finishRound(room);
  g.phase = 'guess';                                                  // caught: one chance to steal a point by naming the word
  fx(room, 'caught');
  nudgeBots(room);
  changed(room);
}
function finishRound(room) {
  const g = room.game, r = g.round, card = Deck.BY_ID.get(r.card);
  stopClocks(room);
  const named = r.caught && r.guesses.includes(r.word);
  const pts = {};
  if (!r.caught) pts[r.chameleon] = Rules.POINTS.escape;
  else if (named) pts[r.chameleon] = Rules.POINTS.named;
  else for (const id of r.seats) if (id !== r.chameleon) pts[id] = Rules.POINTS.caught;
  for (const id in pts) g.scores[id] = (g.scores[id] || 0) + pts[id];

  const st = id => g.stats[id] || (g.stats[id] = freshStats());
  st(r.chameleon).cham++;
  if (!r.caught) st(r.chameleon).escapes++;
  if (named) st(r.chameleon).named++;
  for (const id of r.seats) {
    const v = r.votes[id];
    if (!v || id === r.chameleon) continue;
    if (v === r.chameleon) st(id).right++; else { st(id).wrong++; st(v).framed++; }
  }

  // The game ends when somebody reaches the target and stands alone at the top. Level at the top: play on.
  const seats = seatIds(room);
  const top = Math.max(...seats.map(id => g.scores[id] || 0));
  const leaders = seats.filter(id => (g.scores[id] || 0) === top);
  let next = 'turn';
  if (top >= g.target) { if (leaders.length === 1) next = 'over'; else g.tiebreak = true; }
  r.result = { accused: r.accused, caught: r.caught, named, chameleon: r.chameleon, word: r.word, guesses: r.guesses.slice(), pts, next, tiebreak: next === 'turn' && g.tiebreak };
  r.revealedAt = Date.now();
  g.history.push({
    n: g.n, topic: card.title, word: card.words[r.word], cham: nameOf(room, r.chameleon), accused: r.accused ? nameOf(room, r.accused) : '', caught: r.caught, named,
    guesses: r.guesses.map(i => card.words[i]), spoken: g.clues === 'spoken',
    clues: r.order.map(id => ({ who: nameOf(room, id), text: r.clues[id] || '', cham: id === r.chameleon }))
  });
  g.phase = 'reveal';
  fx(room, 'reveal', { caught: r.caught, named });
  changed(room);
}
function nextRound(room) {
  const g = room.game;
  if (g.round.result && g.round.result.next === 'over') return finish(room);
  deal(room);
}
function leadersOf(room) {
  const g = room.game, seats = seatIds(room);
  const top = Math.max(0, ...seats.map(id => g.scores[id] || 0));
  return seats.filter(id => (g.scores[id] || 0) === top);
}
function finish(room) {
  const g = room.game;
  stopClocks(room);
  g.phase = 'over';
  g.winners = leadersOf(room);
  setAwards(room);
  fx(room, 'over');
  reportProfiles(room);
}
// Save the game to the stats of players who played as their Game Night profile. The top score
// wins (a tie is a win for everyone tied).
function reportProfiles(room) {
  const g = room.game;
  if (!g || g.reported) return;
  g.reported = true;
  const seats = seatIds(room), score = id => g.scores[id] || 0, top = Math.max(0, ...seats.map(score));
  const ps = everyone(room).filter(p => g.stats[p.id]);
  Profiles.report({
    game: 'faux', room: room.code, kind: 'versus', bots: g.bots.length > 0, humans: ps.length, meta: { rounds: g.history ? g.history.length : 0 },
    players: ps.map(p => {
      const st = g.stats[p.id];
      return { gnp: p.gnp, won: top > 0 && g.winners.includes(p.id), score: score(p.id), place: 1 + seats.filter(id => score(id) > score(p.id)).length,
        stats: { points: score(p.id), chameleon: st.cham, escapes: st.escapes, caught: st.right, named: st.named } };
    })
  });
}
function setAwards(room) {
  const g = room.game, awards = [], seats = seatIds(room);
  const times = n => n === 1 ? 'once' : n === 2 ? 'twice' : n + ' times';
  function best(key, least, title, detail) {
    const ranked = seats.filter(id => g.stats[id] && g.stats[id][key] >= least).sort((a, b) => g.stats[b][key] - g.stats[a][key]);
    if (ranked.length) awards.push({ title, who: nameOf(room, ranked[0]), detail: detail(g.stats[ranked[0]][key]) });
  }
  best('escapes', 1, 'Master of Disguise', n => 'Got away with it ' + times(n));
  best('right', 2, 'Bloodhound', n => 'Voted for the real Chameleon ' + times(n));
  best('named', 1, 'Smooth Recovery', n => 'Caught, but named the secret word ' + times(n));
  best('framed', 2, 'Prime Suspect', n => 'Drew ' + n + ' votes while innocent');
  best('wrong', 2, 'Barking Up the Wrong Tree', n => 'Accused the wrong player ' + times(n));
  g.awards = awards.slice(0, 4);
}

/* ------------------------------------------------------------------ bots */

// Run something a little later, but only if the game is still at the same point by then.
function later(room, delay, fn) {
  const g = room.game, r = g.round, phase = g.phase;
  const t = setTimeout(() => {
    room.botTimers = room.botTimers.filter(x => x !== t);
    if (rooms.get(room.code) !== room || room.game !== g || g.round !== r || g.phase !== phase) return;
    try { fn(); } catch (e) { console.error('bot error', e); }
  }, delay);
  room.botTimers.push(t);
}
// Line up whatever the bots have to do at this point of the round. Safe to call again at any time.
function nudgeBots(room) {
  const g = room.game;
  clearBots(room);
  if (!g || !g.round || !g.bots.length) return;
  const r = g.round, card = Deck.BY_ID.get(r.card);
  const bots = r.seats.filter(id => isBot(g, id));
  if (g.phase === 'clue') {
    for (const id of bots) {
      if (r.clues[id] != null) continue;
      later(room, between(BOT_CLUE_MS), () => {
        const said = bots.map(b => r.clues[b]).filter(Boolean);
        r.clues[id] = Bots.clue(card, r.word, id === r.chameleon, said, rand, levelOf(g, id));
        fx(room, 'in');
        if (cluesIn(g)) closeClues(room); else changed(room);
      });
    }
  } else if (g.phase === 'vote') {
    for (const id of bots) {
      if (r.votes[id]) continue;
      later(room, between(BOT_VOTE_MS), () => {
        r.votes[id] = Bots.vote(card, r.word, id, id === r.chameleon, r.seats, r.clues, rand, levelOf(g, id));
        fx(room, 'voted');
        if (r.seats.every(s => r.votes[s])) closeVote(room); else changed(room);
      });
    }
  } else if (g.phase === 'tie' && isBot(g, r.dealer)) {
    later(room, between(BOT_TIE_MS), () => {
      // A bot dealer picks the fishiest of the tied seats (never itself).
      const tied = r.tied.filter(id => id !== r.dealer);
      const pick = Bots.vote(card, r.word, r.dealer, r.dealer === r.chameleon, tied.concat(r.dealer), r.clues, rand, levelOf(g, r.dealer));
      r.tieBy = nameOf(room, r.dealer);
      accuse(room, pick || tied[0]);
    });
  } else if (g.phase === 'guess' && isBot(g, r.chameleon)) {
    later(room, between(BOT_GUESS_MS), () => {
      const heard = r.seats.filter(id => id !== r.chameleon).map(id => r.clues[id] || '');
      takeGuess(room, Bots.infer(card, heard, rand, r.guesses, levelOf(g, r.chameleon)));
    });
  }
}
// The caught Chameleon names a word. Right, or out of guesses, and the round is over.
function takeGuess(room, i) {
  const g = room.game, r = g.round;
  if (!Number.isInteger(i) || i < 0 || i >= Deck.WORDS || r.guesses.includes(i)) return;
  r.guesses.push(i); r.guessesLeft--;
  if (i === r.word || r.guessesLeft <= 0) return finishRound(room);
  fx(room, 'wrong');
  nudgeBots(room);
  changed(room);
}

/* ------------------------------------------------------------- snapshots */

function publicState(room) {
  const g = room.game, p = plan(room);
  const s = {
    t: 'state', now: Date.now(), speed: SPEED, code: room.code, phase: g ? g.phase : 'lobby', settings: room.settings, hostKind: room.hostKind,
    tvOn: Ended.screens(room.tvs) > 0, everyone: everyone(room).map(x => ({ id: x.id, name: x.name, on: x.connected })), captainId: room.captainId,
    plan: p, startError: g ? '' : canStart(room), count: room.players.size
  };
  if (!g) return s;
  const r = g.round, ph = g.phase, card = Deck.BY_ID.get(r.card);
  const open = ph === 'reveal' || ph === 'over';                      // the round is finished: nothing left to hide
  const voted = ph !== 'clue' && ph !== 'vote';                       // the votes have been counted
  const ids = seatIds(room).filter(id => !r.seats.includes(id));      // joined after the deal: in from the next round
  const seat = id => {
    const pl = room.players.get(id);
    return { id, name: nameOf(room, id), bot: isBot(g, id), on: pl ? pl.connected : isBot(g, id), gone: !pl && !isBot(g, id), score: g.scores[id] || 0 };
  };
  s.game = { n: g.n, target: g.target, rating: g.rating, clues: g.clues, clock: g.clock, tiebreak: g.tiebreak };
  s.seats = r.seats.map(seat);
  s.waiting = ids.map(seat);
  s.history = g.history;
  const shownClues = g.clues === 'typed' && r.shown;
  s.round = {
    card: { title: card.title, words: card.words }, dealer: r.dealer, order: r.order, turn: r.turn, clueEndsAt: r.clueEndsAt,
    cluesIn: r.seats.filter(id => g.clues === 'typed' ? r.clues[id] != null : r.order.indexOf(id) < r.turn),
    clues: shownClues ? r.clues : null,
    votesIn: r.seats.filter(id => r.votes[id]), votes: voted ? r.votes : null,
    tied: ph === 'tie' ? r.tied : null, tieBy: voted ? r.tieBy : '', accused: voted && ph !== 'tie' ? r.accused : null,
    caught: (ph === 'guess' || open) && r.caught, chameleon: ph === 'guess' || open ? r.chameleon : null,
    guesses: ph === 'guess' || open ? r.guesses : [], guessesLeft: r.guessesLeft, guessesAllowed: Rules.guessesFor(r.seats.length),
    result: open ? r.result : null,
    canNextAt: ph === 'reveal' ? r.revealedAt + ms(r.caught ? REVEAL_CAUGHT_MS : REVEAL_ESCAPE_MS) : 0
  };
  if (ph === 'over') { s.winners = g.winners; s.awards = g.awards; }
  return s;
}
function pushState(room) {
  const s = publicState(room), g = room.game;
  for (const ws of room.tvs) if (ws.readyState === 1) ws.send(JSON.stringify(Object.assign({}, s, { you: null, tv: true, tvAdmin: !!ws.admin })));
  for (const p of room.players.values()) {
    if (!p.ws || p.ws.readyState !== 1) continue;
    const role = g ? roleOf(g, p) : '';
    const mine = Object.assign({}, s, { you: { id: p.id, name: p.name, captain: p.id === room.captainId, admin: !!p.admin, role } });
    if (p.admin) { mine.blocked = room.blocked; mine.adminReady = true; }
    if (g && role !== 'watch') {
      const r = g.round, live = g.phase !== 'reveal' && g.phase !== 'over';
      // The secret word goes to the phones of the players who are in on it, and nowhere else.
      if (live && role === 'in') mine.word = r.word;
      if (g.phase === 'clue' && r.clues[p.id] != null) mine.myClue = r.clues[p.id];
      if (g.phase === 'vote' && r.votes[p.id]) mine.myVote = r.votes[p.id];
    }
    p.ws.send(JSON.stringify(mine));
  }
}
function scheduleBackup(room) {
  if (!room.backupTimer) room.backupTimer = setTimeout(() => { room.backupTimer = null; sendBackup(room); }, BACKUP_DELAY_MS);
}
function changed(room) {
  room.touched = Date.now();
  pickCaptain(room);
  pushState(room);
  scheduleBackup(room);
}

/* ------------------------------------------------ surviving a restart */

function packRoom(room) {
  const data = {
    v: 1, at: Date.now(), code: room.code, adminToken: room.adminToken, hostKind: room.hostKind, settings: room.settings,
    captainId: room.captainId, used: room.used, pile: room.pile, blocked: room.blocked, game: room.game,
    players: [...room.players.values()].map(p => ({ id: p.id, token: p.token, name: p.name, joinedAt: p.joinedAt, admin: !!p.admin, gnp: p.gnp || '' }))
  };
  const plain = zlib.deflateRawSync(Buffer.from(JSON.stringify(data)));
  const iv = crypto.randomBytes(12), c = crypto.createCipheriv('aes-256-gcm', BACKUP_KEY, iv);
  const body = Buffer.concat([c.update(plain), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), body]).toString('base64');
}
// The sealed copy of the room goes to the TV that started it and to every phone, because there may be no TV.
function sendBackup(room) {
  if (!rooms.has(room.code)) return;
  let blob;
  try { blob = packRoom(room); } catch (e) { return console.error('backup error', e); }
  if (blob.length > BACKUP_MAX) return;
  const msg = { t: 'backup', code: room.code, blob };
  for (const ws of room.tvs) if (ws.admin) send(ws, msg);
  for (const p of room.players.values()) send(p.ws, msg);
}
function unseal(blob) {
  try {
    const raw = Buffer.from(blob, 'base64');
    const d = crypto.createDecipheriv('aes-256-gcm', BACKUP_KEY, raw.subarray(0, 12));
    d.setAuthTag(raw.subarray(12, 28));
    return JSON.parse(zlib.inflateRawSync(Buffer.concat([d.update(raw.subarray(28)), d.final()])).toString());
  } catch (e) { return null; }
}
// Bring a room back from a sealed copy. `proof` says who is asking: the TV's token, or a phone's own seat.
function restoreRoom(blob, code, proof) {
  const data = unseal(blob);
  if (!data || data.v !== 1 || data.code !== code || rooms.has(code)) return null;
  const okTv = proof && proof.token && data.adminToken === proof.token;
  const okPhone = proof && proof.id && data.players.some(p => p.id === proof.id && p.token === proof.seat);
  if (!okTv && !okPhone) return null;
  const room = {
    code, adminToken: data.adminToken, hostKind: data.hostKind || 'tv', touched: Date.now(), settings: Object.assign({}, Rules.DEFAULTS, data.settings, { botLevels: cleanLevels(data.settings && data.settings.botLevels) }),
    players: new Map(), captainId: data.captainId, game: data.game, used: data.used || [], pile: data.pile || [],
    blocked: data.blocked || [], pinFails: [], tvs: new Set(), timer: null, botTimers: [], backupTimer: null
  };
  for (const p of data.players) room.players.set(p.id, Object.assign({ ws: null, connected: false, offAt: Date.now() }, p));
  rooms.set(code, room);
  const g = room.game;
  if (g && g.round) {
    const r = g.round;
    // The clocks start again from the top: a full clue clock, and the bots pick up where the round is.
    if (g.phase === 'clue' && g.clock) { r.clueEndsAt = Date.now() + ms(g.clock * 1000); arm(room, ms(g.clock * 1000), () => { closeClues(room); }); }
    if (g.phase === 'reveal') r.revealedAt = Date.now() - ms(REVEAL_ESCAPE_MS);
    nudgeBots(room);
  }
  console.log('restored room ' + code + ' (' + room.players.size + ' players, ' + (g ? g.phase : 'lobby') + ')');
  return room;
}

/* -------------------------------------------------------------- messages */

const wss = new WebSocketServer({ server, path: '/ws', maxPayload: 512 * 1024 });

wss.on('connection', ws => {
  ws.on('message', raw => {
    let m;
    try { m = JSON.parse(raw); } catch (e) { return; }
    if (Ended.refuse(ws, m)) return;
    if (!m || typeof m.t !== 'string') return;
    try { handle(ws, m); } catch (e) { console.error('message error', m.t, e); }
  });
  ws.on('close', () => {
    const room = ws.room && rooms.get(ws.room);
    if (!room) return;
    if (ws.tv) { room.tvs.delete(ws); return changed(room); }
    const p = room.players.get(ws.pid);
    if (p && p.ws === ws) {
      p.ws = null; p.connected = false; p.offAt = Date.now();
      changed(room);
      // If the host does not come back, the job passes to someone who is here.
      if (p.id === room.captainId) setTimeout(() => { if (rooms.get(room.code) === room && !p.connected) changed(room); }, ms(CAPTAIN_GRACE_MS) + 30).unref();
    }
  });
});

function seat(ws, room, p) {
  if (p.ws && p.ws !== ws) { send(p.ws, { t: 'bumped' }); try { p.ws.close(); } catch (e) { /* gone */ } }
  p.ws = ws; p.connected = true; ws.room = room.code; ws.pid = p.id; ws.tv = false;
  send(ws, { t: 'seated', code: room.code, id: p.id, token: p.token, name: p.name });
  changed(room);
}
function newPlayer(room, name) {
  const p = { id: rid(6), token: rid(18), name, joinedAt: Date.now(), ws: null, connected: false };
  room.players.set(p.id, p);
  if (room.game) dealIn(room.game, p.id, p.name);                   // a late joiner is in from the next round
  return p;
}

function handle(ws, m) {
  if (m.t === 'ping') return send(ws, { t: 'pong' });

  /* ---- the TV: start a room, come back to one, or show a room that a phone started ---- */
  if (m.t === 'tv') {
    if (m.watch) {
      const room = rooms.get(clean(m.watch, 4).toUpperCase());
      if (!room) return send(ws, { t: 'nope', why: 'noroom', msg: 'No game with that code right now.' });
      ws.room = room.code; ws.tv = true; ws.admin = false; room.tvs.add(ws);
      send(ws, { t: 'watching', code: room.code });
      return changed(room);
    }
    const code = clean(m.code, 4).toUpperCase();
    let room = code ? rooms.get(code) : null;
    if (room && room.adminToken !== m.token) room = null;
    if (!room && code && typeof m.blob === 'string' && m.blob.length <= BACKUP_MAX) room = restoreRoom(m.blob, code, { token: String(m.token || '') });
    if (!room) room = newRoom('tv');
    ws.room = room.code; ws.tv = true; ws.admin = true; room.tvs.add(ws);
    send(ws, { t: 'hosting', code: room.code, token: room.adminToken });
    return changed(room);
  }

  /* ---- a phone handing a room back after the server restarted ---- */
  if (m.t === 'restore') {
    const code = clean(m.code, 4).toUpperCase();
    if (!rooms.has(code) && typeof m.blob === 'string' && m.blob.length <= BACKUP_MAX) restoreRoom(m.blob, code, { id: String(m.id || ''), seat: String(m.token || '') });
    return send(ws, { t: 'restored', ok: rooms.has(code) });
  }

  /* ---- a phone starting a phones-only room ---- */
  if (m.t === 'host') {
    const name = clean(m.name, 14);
    if (!name) return send(ws, { t: 'nope', why: 'name', msg: 'Type a name first.' });
    const room = newRoom('phone'), p = newPlayer(room, name);
    p.gnp = Profiles.token(m.gnp);
    room.captainId = p.id;
    return seat(ws, room, p);
  }

  /* ---- phones getting a seat ---- */
  if (m.t === 'rejoin' || m.t === 'join') {
    const code = clean(m.code, 4).toUpperCase(), room = rooms.get(code);
    if (!room) return send(ws, { t: 'nope', why: 'noroom', msg: m.t === 'rejoin' ? '' : 'No game with that code. Check the code and try again.' });
    if (m.t === 'rejoin') {
      const p = room.players.get(String(m.id));
      if (!p || p.token !== m.token) return send(ws, { t: 'nope', why: 'noseat' });
      if (Profiles.token(m.gnp)) p.gnp = Profiles.token(m.gnp);
      return seat(ws, room, p);
    }
    const name = clean(m.name, 14);
    if (!name) return send(ws, { t: 'nope', why: 'name', msg: 'Type a name first.' });
    if (room.blocked.includes(name.toLowerCase())) return send(ws, { t: 'nope', why: 'blocked', msg: 'You can’t join this game.' });
    const same = [...room.players.values()].find(p => p.name.toLowerCase() === name.toLowerCase());
    if (same) {
      if (same.connected) return send(ws, { t: 'nope', why: 'taken', msg: 'Someone is already playing as ' + same.name + '.' });
      same.gnp = Profiles.token(m.gnp) || same.gnp || '';
      return seat(ws, room, same);                                   // came back on a fresh browser: same name takes the seat
    }
    if (room.game && room.game.bots.some(b => b.name.toLowerCase() === name.toLowerCase())) return send(ws, { t: 'nope', why: 'taken', msg: 'A bot is already playing as ' + name + '. Pick another name.' });
    const seatsNow = room.players.size + (room.game ? room.game.bots.length : 0);
    if (room.players.size >= Rules.MAX_PLAYERS || seatsNow >= Rules.MAX_SEATS) return send(ws, { t: 'nope', why: 'full', msg: 'This game is full.' });
    const p = newPlayer(room, name);
    p.gnp = Profiles.token(m.gnp);
    fx(room, 'join');
    return seat(ws, room, p);
  }

  const room = ws.room && rooms.get(ws.room);
  if (!room) return;
  const me = ws.tv ? null : room.players.get(ws.pid);
  if (!ws.tv && !me) return;
  if (ws.tv && !ws.admin) return;                                    // a TV that is only showing a phone's game has no controls
  const admin = ws.tv || !!(me && me.admin);
  const boss = admin || (me && me.id === room.captainId);
  const g = room.game;

  /* ---- unlocking admin controls with the PIN ---- */
  if (m.t === 'adminPin' && me) {
    const now = Date.now();
    room.pinFails = room.pinFails.filter(t => now - t < ROOM_PIN_LOCK_MS);
    if (!ADMIN_PIN_HASH) return send(ws, { t: 'adminNo', msg: 'Admin controls aren’t set up on this server yet.' });
    if (me.pinLockUntil && now < me.pinLockUntil) return send(ws, { t: 'adminNo', msg: 'Too many wrong tries. Wait a minute.' });
    if (room.pinFails.length >= ROOM_PIN_TRIES) return send(ws, { t: 'adminNo', msg: 'Too many wrong tries in this game. Wait ten minutes.' });
    if (!pinMatches(m.pin)) {
      room.pinFails.push(now); me.pinFails = (me.pinFails || 0) + 1;
      if (me.pinFails >= PIN_TRIES) { me.pinFails = 0; me.pinLockUntil = now + PIN_LOCK_MS; }
      return send(ws, { t: 'adminNo', msg: 'Wrong PIN.' });
    }
    me.admin = true; me.pinFails = 0;
    changed(room);                         // the phone gets its admin state first, then the go-ahead
    return send(ws, { t: 'adminOk' });
  }
  if (m.t === 'adminOff' && me) { me.admin = false; return changed(room); }
  if (admin && m.t.startsWith('a_')) return adminAction(ws, room, me, m);

  if (m.t === 'leave' && me) {
    removePlayer(room, me, false, 'left');
    return changed(room);
  }

  /* ---- the lobby ---- */
  if (!g) {
    if (!boss) return;
    if (m.t === 'set') {
      const key = String(m.key), list = Rules.CHOICES[key];
      if (!list || !list.includes(m.value)) return;
      room.settings[key] = m.value;
      return changed(room);
    }
    if (m.t === 'botLevel') {
      const i = Number(m.i);
      if (!(i >= 0 && i <= 2)) return;
      const lv = cleanLevels(room.settings.botLevels); lv[i] = botLevel(m.level);
      room.settings.botLevels = lv;
      return changed(room);
    }
    if (m.t === 'kick') {
      const p = room.players.get(String(m.id));
      if (p) { removePlayer(room, p, false); changed(room); }
      return;
    }
    if (m.t === 'start') {
      const err = canStart(room);
      if (err) return send(ws, { t: 'nope', why: 'start', msg: err });
      startGame(room);
      return changed(room);
    }
    return;
  }

  /* ---- in a game ---- */
  const r = g.round, seated = me && r.seats.includes(me.id);
  if (g.phase === 'clue' && seated) {
    if (m.t === 'clue' && g.clues === 'typed') {
      const text = Rules.tidyClue(m.text);
      if (!text) return send(ws, { t: 'nope', why: 'clue', msg: /\s/.test(String(m.text || '').trim()) ? 'One word only.' : 'Type one word, ' + Rules.CLUE_MAX + ' letters at most.' });
      const first = r.clues[me.id] == null;
      r.clues[me.id] = text;
      if (first) fx(room, 'in');
      return cluesIn(g) ? closeClues(room) : changed(room);
    }
    if (m.t === 'said' && g.clues === 'spoken' && r.order[r.turn] === me.id) {
      r.turn++;
      fx(room, 'in');
      return cluesIn(g) ? closeClues(room) : changed(room);
    }
  }
  if (g.phase === 'vote' && seated && m.t === 'vote') {
    const id = String(m.id);
    if (id === me.id || !r.seats.includes(id)) return;
    const first = !r.votes[me.id];
    r.votes[me.id] = id;
    if (first) fx(room, 'voted');
    return r.seats.every(s => r.votes[s]) ? closeVote(room) : changed(room);
  }
  if (g.phase === 'tie' && m.t === 'tie' && me && (me.id === r.dealer || boss)) {
    const id = String(m.id);
    if (!r.tied.includes(id) || (id === me.id && me.id === r.dealer)) return;
    r.tieBy = nameOf(room, me.id === r.dealer ? r.dealer : me.id);
    return accuse(room, id);
  }
  if (g.phase === 'guess' && m.t === 'guess' && me && me.id === r.chameleon) return takeGuess(room, Number(m.i));
  // Once the reveal has played out, anyone can move the game along.
  if (m.t === 'next' && g.phase === 'reveal') {
    if (Date.now() < r.revealedAt + ms(r.caught ? REVEAL_CAUGHT_MS : REVEAL_ESCAPE_MS) - 30) return;
    nextRound(room);
    return changed(room);
  }
  if (!boss) return;
  if (m.t === 'force') return force(room);
  if (m.t === 'redeal' && g.phase !== 'reveal' && g.phase !== 'over') { deal(room, true); return changed(room); }
  if (m.t === 'again' && g.phase === 'over') { stopClocks(room); room.game = null; return changed(room); }
  if (m.t === 'end') { stopClocks(room); room.game = null; fx(room, 'ended'); return changed(room); }
}

// The host's way past someone who has wandered off: move the round on with what is in so far.
function force(room) {
  const g = room.game, r = g.round;
  if (g.phase === 'clue') {
    if (g.clues === 'spoken') { r.turn++; fx(room, 'in'); return cluesIn(g) ? closeClues(room) : changed(room); }
    return closeClues(room);
  }
  if (g.phase === 'vote') return closeVote(room);
  if (g.phase === 'tie') { r.tieBy = ''; return accuse(room, r.tied[crypto.randomInt(r.tied.length)]); }
  if (g.phase === 'guess') return finishRound(room);                  // no guess: it counts as wrong
}

/* --------------------------------------------------------- admin controls */

// Everything the admin panel on a phone can do. The TV that started the room may do these too.
function adminAction(ws, room, me, m) {
  const g = room.game, say = msg => send(ws, { t: 'nope', why: 'admin', msg });
  const target = m.id != null ? room.players.get(String(m.id)) : null;
  const midRound = g && g.phase !== 'over' && g.phase !== 'reveal';

  if (m.t === 'a_kick') {
    if (!target) return;
    removePlayer(room, target, !!m.block);
    fx(room, 'kicked');
    return changed(room);
  }
  if (m.t === 'a_host') {
    if (!target) return;
    room.captainId = target.id;
    return changed(room);
  }
  if (m.t === 'a_rename') {
    if (!target) return;
    const name = clean(m.name, 14);
    if (!name) return;
    const lower = name.toLowerCase();
    if ([...room.players.values()].some(p => p !== target && p.name.toLowerCase() === lower) || (g && g.bots.some(b => b.name.toLowerCase() === lower))) return say('Someone is already called ' + name + '.');
    target.name = name;
    if (g) g.names[target.id] = name;
    return changed(room);
  }
  if (m.t === 'a_unblock') {
    const name = String(m.name || '').toLowerCase();
    room.blocked = m.all ? [] : room.blocked.filter(n => n !== name);
    return changed(room);
  }
  if (!g) return;
  if (m.t === 'a_score') {
    const id = String(m.id), delta = Math.max(-5, Math.min(5, Math.trunc(Number(m.delta)) || 0));
    if (!delta || g.scores[id] == null || !seatIds(room).includes(id)) return;
    g.scores[id] = Math.max(0, g.scores[id] + delta);
    if (g.phase === 'over') g.winners = leadersOf(room);
    return changed(room);
  }
  if (m.t === 'a_redeal' && midRound) { deal(room, true); return changed(room); }   // a new card, a new Chameleon, nobody scores
  if (m.t === 'a_force' && midRound) return force(room);                            // move on with what is in so far
}

// Take a player out of the room, mid-game or not. A blocked name can't join this room again.
function removePlayer(room, p, block, why) {
  const g = room.game;
  const midRound = g && g.round && g.round.seats.includes(p.id) && g.phase !== 'over' && g.phase !== 'reveal';
  room.players.delete(p.id);
  if (block && !room.blocked.includes(p.name.toLowerCase())) room.blocked.push(p.name.toLowerCase());
  if (p.ws) { send(p.ws, { t: 'left', why: why || 'kicked' }); p.ws.pid = null; p.ws.room = null; }
  if (g && !room.players.size) { stopClocks(room); room.game = null; return; }      // only bots left: nothing to play
  if (midRound) deal(room, true);            // someone at the table left mid-round: the round is dealt again
  else if (g && g.phase === 'over') g.winners = leadersOf(room);
}

/* ------------------------------------------------------------ housekeeping */

setInterval(() => {
  const now = Date.now();
  for (const [code, room] of rooms) {
    if (now - room.touched > ROOM_IDLE_MS) { stopClocks(room); clearTimeout(room.backupTimer); rooms.delete(code); }
  }
}, 10 * 60 * 1000).unref();

if (require.main === module) server.listen(PORT, () => console.log('Friend or Faux is up on port ' + PORT + ' (build ' + BUILD + ')'));

module.exports = { server, rooms, packRoom, restoreRoom, REVEAL_CAUGHT_MS, REVEAL_ESCAPE_MS };
