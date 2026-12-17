/* Friend or Faux — shared by the TV page and the phone page. */
(function () {
  'use strict';
  var G = window.Game = {};
  var R = window.Rules;

  G.TITLE = 'Friend or Faux';
  // Goes up with every change; CHANGELOG.md says what each one was.
  G.VERSION = '1.5.0';

  G.$ = function (sel, root) { return (root || document).querySelector(sel); };
  G.esc = function (s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  };
  // The bots that will sit in, each with its own difficulty. With edit, each gets a slider (sent when let go).
  G.BOT_LEVELS = ['Rookie', 'Easy', 'Normal', 'Hard', 'Expert'];
  G.botChips = function (n, levels, edit) {
    var s = '';
    for (var i = 0; i < n; i++) {
      var v = (levels && levels[i]) || 3;
      s += '<span class="name botchip lvlchip"><span>Bot ' + (i + 1) + '</span><b>' + G.BOT_LEVELS[v - 1] + '</b>' +
        (edit ? '<input type="range" min="1" max="5" step="1" value="' + v + '" data-botlvl="' + i + '" aria-label="Bot ' + (i + 1) + ' difficulty">' : '') + '</span>';
    }
    return s;
  };
  // Wire the sliders under root: the label follows the thumb, the level is sent when it is let go.
  G.wireBotSliders = function (root, send) {
    root.addEventListener('input', function (e) { var i = e.target.closest && e.target.closest('input[data-botlvl]'); if (i) i.previousElementSibling.textContent = G.BOT_LEVELS[i.value - 1]; });
    root.addEventListener('change', function (e) { var i = e.target.closest && e.target.closest('input[data-botlvl]'); if (i) send({ t: 'botLevel', i: Number(i.getAttribute('data-botlvl')), level: Number(i.value) }); });
  };
  G.plural = function (n, one, many) { return n + ' ' + (n === 1 ? one : (many || one + 's')); };
  // "Ana", "Ana and Ben", "Ana, Ben and Cam"
  G.list = function (names) {
    if (names.length < 2) return names.join('');
    return names.slice(0, -1).join(', ') + ' and ' + names[names.length - 1];
  };

  G.store = {
    get: function (k, d) { try { var v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set: function (k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* private mode */ } },
    del: function (k) { try { localStorage.removeItem(k); } catch (e) { /* private mode */ } }
  };

  /* ---- live connection with automatic reconnect ---- */
  G.connect = function (opts) {
    var ws = null, timer = null, tries = 0;
    var myBuild = document.documentElement.getAttribute('data-build');
    function freshCheck() {
      if (!myBuild || !window.fetch) return;
      fetch('/version', { cache: 'no-store' }).then(function (r) { return r.ok ? r.text() : ''; }).then(function (v) {
        if (!/^[0-9a-f]{12}$/.test(v) || v === myBuild) return;
        var last = Number(G.store.get('fof.reloadAt', 0));
        if (Date.now() - last < 30000) return;
        G.store.set('fof.reloadAt', Date.now());
        location.reload();
      }).catch(function () { /* offline: try again next time */ });
    }
    function open() {
      timer = null;
      try { ws = new WebSocket((location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/ws'); } catch (e) { return retry(); }
      var mine = ws;
      mine.onopen = function () {
        tries = 0; freshCheck();
        if (opts.onStatus) opts.onStatus(true);
        var h = opts.hello && opts.hello();
        if (h) mine.send(JSON.stringify(h));
      };
      mine.onmessage = function (e) { var m; try { m = JSON.parse(e.data); } catch (err) { return; } opts.onMessage(m); };
      mine.onclose = function () { if (ws !== mine) return; if (opts.onStatus) opts.onStatus(false); retry(); };
      mine.onerror = function () { try { mine.close(); } catch (e) { /* ignore */ } };
    }
    function retry() { if (timer) return; timer = setTimeout(open, Math.min(4000, 300 + 500 * tries++)); }
    var api = { send: function (m) { if (ws && ws.readyState === 1) { ws.send(JSON.stringify(m)); return true; } return false; } };
    open();
    setInterval(function () { api.send({ t: 'ping' }); }, 20000);
    setInterval(function () { try { fetch('/health').catch(function () {}); freshCheck(); } catch (e) { /* ignore */ } }, 4 * 60 * 1000);
    document.addEventListener('visibilitychange', function () {
      if (!document.hidden && (!ws || ws.readyState > 1)) { if (timer) { clearTimeout(timer); timer = null; } tries = 0; open(); }
    });
    return api;
  };

  G.stayAwake = function () {
    var lock = null;
    function ask() {
      if (!navigator.wakeLock || document.hidden) return;
      try { navigator.wakeLock.request('screen').then(function (l) { lock = l; l.addEventListener('release', function () { lock = null; }); }).catch(function () {}); } catch (e) { /* not allowed here */ }
    }
    ask();
    document.addEventListener('visibilitychange', function () { if (!document.hidden) ask(); });
    document.addEventListener('click', function () { if (!lock) ask(); }, { passive: true });
  };

  /* ---- the clock: the server's time, not this device's ---- */
  var skew = 0, speed = 1;
  G.sync = function (state) { skew = state.now - Date.now(); speed = state.speed || 1; };
  // Milliseconds of game time until a moment the server named.
  G.msUntil = function (at) { return at ? Math.max(0, (at - (Date.now() + skew)) * speed) : 0; };

  /* ---- pieces of the look ---- */
  // The chameleon. Its skin slowly drifts through colours, which is the whole idea of the animal.
  G.mascot = function (cls) {
    return '<svg class="mascot ' + (cls || '') + '" viewBox="0 0 124 92" aria-hidden="true">' +
      '<path d="M8 82H116" stroke="#8A5A2B" stroke-width="6" stroke-linecap="round"/>' +
      '<path class="skin-s" d="M36 62C14 64 6 44 19 37c10-5 20 4 14 12-4 5-11 2-9-3" fill="none" stroke-width="8" stroke-linecap="round"/>' +
      '<path class="skin-s" d="M52 64 47 79M72 65l5 14" fill="none" stroke-width="7" stroke-linecap="round"/>' +
      '<path class="skin-f" d="M30 60c0-22 20-36 42-34l14-12c3-2 6 0 6 3l1 13c6 3 10 7 13 12l8 3c5 2 4 9-1 9l-13 2c-6 8-18 13-32 13H42c-7 0-12-4-12-9Z"/>' +
      '<path d="M46 42c6-5 13-7 20-7M42 53c8-6 17-9 27-9M50 63c6-4 12-6 19-6" fill="none" stroke="#071C15" stroke-opacity=".22" stroke-width="3.4" stroke-linecap="round"/>' +
      '<circle cx="89" cy="42" r="9.5" fill="#FFF4D6" stroke="#071C15" stroke-width="2.4"/><circle cx="91" cy="42" r="3.6" fill="#071C15"/>' +
      '<path d="M100 54h12" stroke="#071C15" stroke-width="2.6" stroke-linecap="round" opacity=".6"/></svg>';
  };
  G.logo = function (cls) {
    return '<div class="logo ' + (cls || '') + '">' + G.mascot('logo-mark') +
      '<div class="logo-words"><span class="logo-a">Friend or</span><span class="logo-b">Faux</span></div></div>';
  };
  // The sixteen words. o.secret lights one up; o.pick makes them buttons (the Chameleon's guess);
  // o.wrong marks guesses that missed; o.reveal plays the reveal on the lit word.
  G.grid = function (card, o) {
    o = o || {};
    var wrong = o.wrong || [], s = '<div class="grid' + (o.pick ? ' pick' : '') + (o.reveal ? ' reveal' : '') + '">';
    card.words.forEach(function (w, i) {
      var miss = wrong.indexOf(i) >= 0;
      // Long words are set smaller so that they fit on a tile without breaking in the middle.
      var tok = Math.max.apply(null, w.split(/[\s-]+/).map(function (t) { return t.length; }));
      var size = tok >= 12 ? ' xxlong' : tok >= 11 || w.length > 18 ? ' xlong' : tok >= 9 || w.length > 13 ? ' long' : '';
      var cls = 'tile' + (o.secret === i ? ' secret' : '') + (miss ? ' wrong' : '') + size;
      if (o.pick && !miss) s += '<button class="' + cls + '" data-act="guess" data-i="' + i + '"><span>' + G.esc(w) + '</span></button>';
      else s += '<div class="' + cls + '"><span>' + G.esc(w) + '</span></div>';
    });
    return s + '</div>';
  };
  G.board = function (card, o) {
    return '<div class="board"><div class="board-title"><small>The topic</small><span>' + G.esc(card.title) + '</span></div>' + G.grid(card, o) + '</div>';
  };
  G.tags = function (seat, dealer) {
    return (seat.bot ? '<i class="tag bot">bot</i>' : '') + (dealer === seat.id ? '<i class="tag deal">dealer</i>' : '');
  };

  /* ---- sounds, made on the spot ---- */
  var ac = null, muted = G.store.get('fof.muted', false);
  function audio() {
    if (muted) return null;
    try { if (!ac) ac = new (window.AudioContext || window.webkitAudioContext)(); if (ac.state === 'suspended') ac.resume(); } catch (e) { return null; }
    return ac;
  }
  document.addEventListener('pointerdown', function () { audio(); }, { passive: true });
  function tone(freq, start, dur, type, vol, slideTo) {
    var a = audio(); if (!a) return;
    var o = a.createOscillator(), g = a.createGain(), t0 = a.currentTime + start;
    o.type = type || 'sine'; o.frequency.setValueAtTime(freq, t0);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(vol || 0.2, t0 + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g); g.connect(a.destination); o.start(t0); o.stop(t0 + dur + 0.05);
  }
  // A wooden knock, like a marimba bar: a sine with a quick click on top.
  function knock(freq, start, vol) { tone(freq, start, 0.22, 'sine', vol || 0.24); tone(freq * 4, start, 0.03, 'triangle', (vol || 0.24) * 0.5); }
  function swish(start, dur, vol, from, to) {
    var a = audio(); if (!a) return;
    var n = Math.floor(a.sampleRate * dur), buf = a.createBuffer(1, n, a.sampleRate), d = buf.getChannelData(0);
    for (var i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    var src = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain(), t0 = a.currentTime + start;
    src.buffer = buf; f.type = 'bandpass'; f.Q.value = 1.2; f.frequency.setValueAtTime(from || 1200, t0);
    if (to) f.frequency.exponentialRampToValueAtTime(to, t0 + dur);
    g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(vol || 0.12, t0 + 0.03); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(f); f.connect(g); g.connect(a.destination); src.start(t0);
  }
  G.sound = {
    join: function () { knock(660, 0); knock(880, 0.09); },
    start: function () { [392, 494, 587, 784].forEach(function (f, i) { knock(f, i * 0.11); }); },
    deal: function () { swish(0, 0.16, 0.1, 2400, 900); swish(0.13, 0.16, 0.1, 2400, 900); knock(523, 0.3); knock(698, 0.42); },
    in: function () { knock(784, 0, 0.14); },
    clues: function () { swish(0, 0.3, 0.12, 700, 3200); [587, 698, 880].forEach(function (f, i) { knock(f, 0.22 + i * 0.09); }); },
    voted: function () { knock(440, 0, 0.14); },
    tie: function () { tone(330, 0, 0.22, 'triangle', 0.2); tone(330, 0.28, 0.3, 'triangle', 0.2); },
    caught: function () { [784, 622, 523].forEach(function (f, i) { tone(f, i * 0.13, 0.2, 'square', 0.1); }); tone(98, 0.4, 0.5, 'sine', 0.3, 60); },
    wrong: function () { tone(170, 0, 0.35, 'sawtooth', 0.14, 110); },
    tick: function (last) { tone(last ? 1320 : 880, 0, last ? 0.25 : 0.07, 'square', 0.05); },
    // How the round came out: the table wins, the Chameleon steals a point, or the Chameleon slips away.
    reveal: function (caught, named) {
      if (caught && !named) { tone(170, 0, 0.3, 'sawtooth', 0.12, 110); [523, 659, 784, 1047].forEach(function (f, i) { knock(f, 0.45 + i * 0.1); }); return; }
      if (caught) { [523, 659, 784, 988, 1319].forEach(function (f, i) { knock(f, i * 0.08, 0.2); }); return; }
      tone(300, 1.3, 0.5, 'sine', 0.2, 1500); [784, 659, 784, 1047].forEach(function (f, i) { knock(f, 2.9 + i * 0.11); });
    },
    over: function () { [523, 659, 784, 1047, 784, 1047, 1319].forEach(function (f, i) { knock(f, i * 0.13); }); },
    muted: function () { return muted; },
    toggle: function () { muted = !muted; G.store.set('fof.muted', muted); return muted; }
  };
  G.buzz = function (pattern) { try { if (navigator.vibrate) navigator.vibrate(pattern); } catch (e) { /* not supported */ } };

  /* ---- confetti for the winners ---- */
  G.confetti = function (colors) {
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    var c = document.createElement('canvas'); c.className = 'confetti'; document.body.appendChild(c);
    var x = c.getContext('2d'), w = c.width = innerWidth, h = c.height = innerHeight, bits = [], t0 = performance.now();
    colors = colors || ['#C6F432', '#FF4F8B', '#FFF4D6', '#3CD3C0', '#FFC93C', '#8FE36B'];
    for (var i = 0; i < 180; i++) bits.push({ x: Math.random() * w, y: -20 - Math.random() * h * 0.6, s: 6 + Math.random() * 10, vy: 2 + Math.random() * 4, vx: -1.5 + Math.random() * 3, r: Math.random() * 6, vr: -0.2 + Math.random() * 0.4, c: colors[i % colors.length] });
    (function frame(now) {
      x.clearRect(0, 0, w, h);
      bits.forEach(function (b) { b.x += b.vx; b.y += b.vy; b.r += b.vr; x.save(); x.translate(b.x, b.y); x.rotate(b.r); x.fillStyle = b.c; x.fillRect(-b.s / 2, -b.s / 4, b.s, b.s / 2); x.restore(); });
      if (now - t0 < 6000) requestAnimationFrame(frame); else c.remove();
    })(t0);
  };

  /* ---- pop-ups ---- */
  G.toast = function (text) {
    var el = document.createElement('div'); el.className = 'toast'; el.textContent = text; document.body.appendChild(el);
    setTimeout(function () { el.classList.add('out'); setTimeout(function () { el.remove(); }, 400); }, 2800);
  };
  // A pop-up. Its body scrolls on its own; the X in the corner, the backdrop and Escape always close it.
  G.sheet = function (html, title, cls) {
    var wrap = document.createElement('div'); wrap.className = 'sheet-wrap';
    wrap.innerHTML = '<div class="sheet ' + (cls || '') + '" role="dialog" aria-modal="true">' +
      '<div class="sheet-head"><h3>' + G.esc(title || '') + '</h3><button class="sheet-x" data-x="close" aria-label="Close">✕</button></div>' +
      '<div class="sheet-body">' + html + '</div></div>';
    wrap.addEventListener('click', function (e) { if (e.target === wrap || e.target.closest('[data-x="close"]')) G.closeSheet(wrap); });
    wrap.addEventListener('touchmove', function (e) { if (!e.target.closest('.sheet-body')) e.preventDefault(); }, { passive: false });
    document.body.appendChild(wrap); document.documentElement.classList.add('locked');
    return wrap;
  };
  G.onSheetClose = null;
  G.closeSheet = function (w) {
    if (G.onSheetClose) G.onSheetClose(w);
    w.remove();
    if (!document.querySelector('.sheet-wrap')) document.documentElement.classList.remove('locked');
  };
  G.closeSheets = function () { document.querySelectorAll('.sheet-wrap').forEach(G.closeSheet); };
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') { var all = document.querySelectorAll('.sheet-wrap'); if (all.length) G.closeSheet(all[all.length - 1]); } });
  G.ask = function (title, body, yes, onYes, no) {
    var w = G.sheet((body ? '<p>' + G.esc(body) + '</p>' : '') +
      '<div class="sheet-btns"><button class="btn ghost" data-x="close">' + G.esc(no || 'Cancel') + '</button><button class="btn primary" data-y="1">' + G.esc(yes) + '</button></div>', title);
    w.addEventListener('click', function (e) { if (e.target.closest('[data-y]')) { G.closeSheet(w); onYes(); } });
    return w;
  };
  // Ask for one line of text (a name, a game code).
  G.prompt = function (title, label, value, max, yes, onYes, caps) {
    var w = G.sheet('<form><label class="field">' + G.esc(label) + '<input maxlength="' + max + '" value="' + G.esc(value || '') + '"' + (caps ? ' class="code" autocapitalize="characters" autocomplete="off" placeholder="ABCD"' : '') + '></label>' +
      '<div class="sheet-btns"><button class="btn ghost" type="button" data-x="close">Cancel</button><button class="btn primary" type="submit">' + G.esc(yes) + '</button></div></form>', title);
    var input = w.querySelector('input'); setTimeout(function () { input.focus(); input.select(); }, 40);
    w.querySelector('form').addEventListener('submit', function (e) { e.preventDefault(); var v = input.value.trim(); G.closeSheet(w); if (v) onYes(v); });
    return w;
  };
  G.HOW = function (target) {
    return '<div class="help"><p>Sixteen words go up on a card. Everyone is told which one is the <b>secret word</b>, except one player: the <b>Chameleon</b>, who has to fake it.</p>' +
      '<h3>Each round</h3><ol><li>Check your phone. Either one word is lit up, or you are the Chameleon.</li>' +
      '<li>Everyone gives <b>one word</b> as a clue. Clear enough to prove you know the secret word, vague enough that the Chameleon can’t work it out.</li>' +
      '<li>The Chameleon doesn’t know the word, so they bluff a clue and try to blend in.</li>' +
      '<li>Talk it over, then everyone votes for who they think the Chameleon is. If the vote is tied, the dealer decides.</li></ol>' +
      '<h3>Points</h3><ul><li>Vote for the wrong player and the Chameleon <b>escapes</b>: 2 points to the Chameleon.</li>' +
      '<li>Catch the Chameleon and they get one guess at the secret word (two guesses at a table of three). Right: <b>1 point</b> to the Chameleon. Wrong: <b>2 points</b> to everyone else.</li>' +
      '<li>First to ' + (target || R.DEFAULTS.target) + ' wins. Level at the top? Play on until someone is ahead.</li></ul>' +
      '<h3>Only one or two of you?</h3><ul><li>The game needs three at the table, so <b>bots</b> sit in to make four. They give clues, vote and score like anyone else.</li>' +
      '<li>Any seat can be the Chameleon. With two of you, it might be your friend, or it might be a bot.</li>' +
      '<li>Bots can’t hear, so with bots at the table the clues are typed.</li></ul>' +
      '<h3>A good clue</h3><ul><li>One word. Don’t say a word that is on the card.</li><li>Too obvious and the Chameleon will guess the word if they are caught.</li><li>Too clever and your friends will think it’s you.</li></ul></div>';
  };
})();

/* ---- Game Night: back to the hub ----
   The same block is at the end of common.js in every game on Game Night, so the way back looks
   and works the same everywhere. On a phone the house button sits in the game's own top bar
   when there is one (GN.dock), otherwise in a corner. On the TV it is a small "Game Night" tab at
   the top that fades out until someone moves the mouse. If this page is in a room, it asks first.
   The only line that differs between games is GN below. */
(function () {
  'use strict';
  var HUB = 'https://friendgamenight.onrender.com/';
  var GN = { phone: 'top-left', tv: 'top-center', dock: '.bar-right', before: '.icon-btn', cls: 'icon-btn' };
  // phone/tv: top-left, top-center, top-right, bottom-left… for the loose button.
  // dock: selectors (comma = try in order) for a bar on the phone page to sit in; before: put it
  // in front of this child (else first); cls: the game's own small round button class.
  if (window.__gnHome) return;
  window.__gnHome = true;

  // Know whether this page is in a room: any live connection means leaving needs a yes.
  var socks = [];
  var Native = window.WebSocket;
  if (Native) {
    var Wrapped = function (url, protocols) {
      var s = protocols === undefined ? new Native(url) : new Native(url, protocols);
      socks.push(s);
      return s;
    };
    Wrapped.prototype = Native.prototype;
    ['CONNECTING', 'OPEN', 'CLOSING', 'CLOSED'].forEach(function (k) { Wrapped[k] = Native[k]; });
    window.WebSocket = Wrapped;
  }
  function inRoom() {
    socks = socks.filter(function (s) { return s.readyState === 0 || s.readyState === 1; });
    return socks.length > 0;
  }

  function start() {
    if (!document.body || document.getElementById('gn-home')) return;
    var tv = /^\/tv(\.html)?\/?$/.test(location.pathname);
    var pos = (tv ? GN.tv : GN.phone) || 'top-left';
    var v = pos.split('-');
    var side = v[1] === 'center' ? 'left:50%;margin-left:-58px' : v[1] + ':calc(10px + env(safe-area-inset-' + v[1] + ',0px))';

    var css = document.createElement('style');
    css.textContent =
      '#gn-home{position:fixed;' + v[0] + ':calc(10px + env(safe-area-inset-' + v[0] + ',0px));' + side + ';' +
      'z-index:45;display:flex;align-items:center;gap:7px;height:36px;min-width:36px;padding:0 9px;box-sizing:border-box;margin:0;' +
      'border:1px solid rgba(255,255,255,.28);border-radius:999px;background:rgba(7,11,36,.62);color:#fff;cursor:pointer;' +
      'font:700 13px/1 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;letter-spacing:.01em;-webkit-tap-highlight-color:transparent;' +
      'backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px);box-shadow:0 2px 10px rgba(0,0,0,.3);opacity:.8;transition:opacity .35s,transform .15s}' +
      '#gn-home:hover,#gn-home:focus-visible{opacity:1}#gn-home:active{transform:scale(.94)}' +
      '#gn-home:focus-visible{outline:2px solid #F7C948;outline-offset:2px}' +
      '#gn-home svg{width:18px;height:18px;flex:none;display:block}' +
      '#gn-home span{display:none;white-space:nowrap}' +
      '#gn-home.gn-tv{height:40px;padding:0 14px 0 11px;font-size:15px}#gn-home.gn-tv span{display:inline}' +
      '#gn-home.gn-tv.gn-rest{opacity:0;pointer-events:none}#gn-home.gn-off{display:none}' +
      '#gn-dock{flex:none;cursor:pointer;-webkit-tap-highlight-color:transparent;padding:0;vertical-align:middle}' +
      '#gn-dock.gn-plain{display:inline-flex;align-items:center;justify-content:center;width:30px;height:30px;margin:0 8px 0 0;border-radius:50%;' +
      'border:1px solid rgba(255,255,255,.3);background:rgba(255,255,255,.1);color:inherit}' +
      '#gn-dock svg{width:1.15em;height:1.15em;display:block;margin:auto}#gn-dock.gn-plain svg{width:17px;height:17px}' +
      '#gn-dock:focus-visible{outline:2px solid #F7C948;outline-offset:2px}' +
      '#gn-sheet{position:fixed;inset:0;z-index:2147483000;display:flex;align-items:center;justify-content:center;padding:20px;' +
      'background:rgba(4,6,20,.72);backdrop-filter:blur(4px);-webkit-backdrop-filter:blur(4px);animation:gnIn .18s ease-out;' +
      'font:16px/1.4 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}' +
      '#gn-sheet .gn-box{width:100%;max-width:340px;background:#0E1542;color:#fff;border:2px solid #2B3784;border-radius:18px;padding:22px 20px 18px;' +
      'text-align:center;box-shadow:0 20px 60px rgba(0,0,0,.55)}' +
      '#gn-sheet h2{margin:0 0 8px;font-size:20px;font-weight:800;color:#fff;letter-spacing:0;text-transform:none}' +
      '#gn-sheet p{margin:0 0 18px;font-size:15px;color:#C9CFF2}' +
      '#gn-sheet button{display:block;width:100%;margin:0 0 10px;padding:13px 16px;border-radius:12px;font-family:inherit;font-size:16px;font-weight:800;line-height:1.2;cursor:pointer;' +
      'letter-spacing:0;text-transform:none;-webkit-tap-highlight-color:transparent}' +
      '#gn-sheet .gn-go{background:#F7C948;color:#070B24;border:0;box-shadow:0 3px 0 #B8901E}' +
      '#gn-sheet .gn-stay{background:transparent;color:#fff;border:1px solid #2B3784;margin:0}' +
      '#gn-sheet button:focus-visible{outline:2px solid #fff;outline-offset:2px}' +
      '@keyframes gnIn{from{opacity:0}to{opacity:1}}' +
      '@media print{#gn-home,#gn-sheet{display:none}}';
    document.head.appendChild(css);

    var btn = document.createElement('button');
    btn.type = 'button';
    btn.id = 'gn-home';
    if (tv) btn.className = 'gn-tv';
    btn.setAttribute('aria-label', 'Back to Game Night');
    btn.title = 'Back to Game Night to switch games';
    btn.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
      '<path d="M3 11.2 12 4l9 7.2"/><path d="M5.5 9.6V20h4.8v-5.6h3.4V20h4.8V9.6"/></svg><span>Game Night</span>';
    document.body.appendChild(btn);

    // On the TV the button rests out of sight and comes back when the mouse moves.
    if (tv) {
      var rest = null;
      var wake = function () {
        btn.classList.remove('gn-rest');
        clearTimeout(rest);
        rest = setTimeout(function () { if (document.activeElement !== btn) btn.classList.add('gn-rest'); }, 4000);
      };
      ['mousemove', 'mousedown', 'touchstart', 'keydown'].forEach(function (e) { window.addEventListener(e, wake, { passive: true }); });
      btn.addEventListener('blur', wake);
      wake();
      clearTimeout(rest);
      rest = setTimeout(function () { btn.classList.add('gn-rest'); }, 8000);
    }

    // Phone: sit in the game's own top bar while one is on screen. Games redraw their bars, so
    // keep putting it back; the loose corner button shows only when there is no bar to sit in.
    var HOUSE = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
      '<path d="M3 11.2 12 4l9 7.2"/><path d="M5.5 9.6V20h4.8v-5.6h3.4V20h4.8V9.6"/></svg>';
    if (!tv && GN.dock) {
      var dock = document.createElement('button');
      dock.type = 'button';
      dock.id = 'gn-dock';
      dock.className = GN.cls || 'gn-plain';
      dock.setAttribute('aria-label', 'Back to Game Night');
      dock.title = 'Back to Game Night to switch games';
      dock.innerHTML = HOUSE;
      dock.addEventListener('click', press);
      var seen = function (el) { return !!(el && el.offsetParent !== null); };
      var place = function () {
        var sels = GN.dock.split(','), host = null, i, list, j;
        for (i = 0; i < sels.length && !host; i++) {
          list = document.querySelectorAll(sels[i]);
          for (j = 0; j < list.length; j++) if (seen(list[j])) { host = list[j]; break; }
        }
        if (host) {
          var ref = GN.before ? host.querySelector(':scope > ' + GN.before) : host.firstChild;
          if (dock.parentNode !== host || (ref && dock.nextSibling !== ref && ref !== dock)) host.insertBefore(dock, ref || null);
        } else if (dock.parentNode) dock.parentNode.removeChild(dock);
        var on = seen(dock);
        if (btn.classList.contains('gn-off') !== on) btn.classList.toggle('gn-off', on);
      };
      new MutationObserver(place).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'hidden'] });
      place();
    }

    function go() {
      try { window.location.replace(HUB); } catch (e) { window.location.href = HUB; }
    }

    function ask() {
      if (document.getElementById('gn-sheet')) return;
      var back = document.activeElement;
      var wrap = document.createElement('div');
      wrap.id = 'gn-sheet';
      wrap.setAttribute('role', 'dialog');
      wrap.setAttribute('aria-modal', 'true');
      wrap.setAttribute('aria-labelledby', 'gn-head');
      wrap.innerHTML = '<div class="gn-box"><h2 id="gn-head">Switch games?</h2><p>' +
        (tv ? 'This screen goes back to Game Night. Anyone still playing loses the big screen for this game.'
            : 'This phone leaves the game and goes back to Game Night. Everyone else keeps playing.') +
        '</p><button type="button" class="gn-go">Back to Game Night</button><button type="button" class="gn-stay">Stay in this game</button></div>';
      function close() {
        document.removeEventListener('keydown', key, true);
        if (wrap.parentNode) wrap.parentNode.removeChild(wrap);
        if (back && back.focus) try { back.focus(); } catch (e) { /* gone */ }
      }
      function key(e) {
        if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); }
        else if (e.key === 'Tab') {
          var b = wrap.querySelectorAll('button'), first = b[0], last = b[b.length - 1];
          if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
          else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
        }
        e.stopPropagation();
      }
      wrap.querySelector('.gn-go').onclick = go;
      wrap.querySelector('.gn-stay').onclick = close;
      wrap.addEventListener('click', function (e) { if (e.target === wrap) close(); });
      ['pointerdown', 'touchstart', 'mousedown', 'keyup', 'keypress'].forEach(function (t) {
        wrap.addEventListener(t, function (e) { e.stopPropagation(); });
      });
      document.addEventListener('keydown', key, true);
      document.body.appendChild(wrap);
      wrap.querySelector('.gn-stay').focus();
    }

    function press(e) {
      e.preventDefault();
      e.stopPropagation();
      if (inRoom()) ask(); else go();
    }
    btn.addEventListener('click', press);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();

/* ---- Game Night profiles (same block in every game; master copy in the Game-Night repo, profiles/gnp-block.js) ----
   Lets a phone play as a Game Night profile so the game's result is saved to that person's stats.
   - The hub hands the profile over in the address (#gnp=...); it is kept on this phone.
   - Guest is the default. A switch appears wherever the page has <div class="gnp-slot"></div>
     (the join screen). The choice is remembered on this phone.
   - The page adds GNP.token() to its join messages; '' means guest.
   - An input with data-gnp-name gets the profile's name when the player picks their profile. */
(function () {
  'use strict';
  if (window.GNP) return;
  var HUB = 'https://friendgamenight.onrender.com';
  var KEY = 'gn-profile', USE = 'gn-profile-use';
  function get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function put(k, v) { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) { /* private mode */ } }
  function read() {
    try {
      var p = JSON.parse(get(KEY) || 'null');
      return p && /^[0-9a-f]{32,64}$/.test(p.token || '') ? { token: p.token, name: String(p.name || '').slice(0, 16), emoji: String(p.emoji || '🙂').slice(0, 8) } : null;
    } catch (e) { return null; }
  }
  // The hub sends #gnp=<base64 of {"token","name","emoji"}> (or #gnp=out to sign out here).
  (function fromHash() {
    var m = /(?:^#|&)gnp=([^&]*)/.exec(location.hash || '');
    if (!m) return;
    if (m[1] === 'out') { put(KEY, null); put(USE, null); }
    else {
      try {
        var b = m[1].replace(/-/g, '+').replace(/_/g, '/');
        var p = JSON.parse(decodeURIComponent(escape(atob(b))));
        if (p && /^[0-9a-f]{32,64}$/.test(p.token || '')) {
          var old = read();
          put(KEY, JSON.stringify({ token: p.token, name: p.name, emoji: p.emoji }));
          if (!old || old.token !== p.token || p.use) put(USE, '1');   // just signed in on the hub: play as yourself
        }
      } catch (e) { /* bad link: ignore */ }
    }
    var rest = (location.hash || '').replace(/^#/, '').split('&').filter(function (s) { return !/^gnp=/.test(s); }).join('&');
    try { history.replaceState(history.state, '', location.pathname + location.search + (rest ? '#' + rest : '')); } catch (e) { /* old browser */ }
  })();

  var GNP = window.GNP = {
    profile: read,
    using: function () { return !!read() && get(USE) === '1'; },
    token: function () { var p = read(); return p && get(USE) === '1' ? p.token : ''; },
    use: function (on) { put(USE, on ? '1' : '0'); paint(); },
    signInLink: function () { return HUB + '/#profile=' + encodeURIComponent(location.origin + location.pathname + location.search); }
  };

  var css = '.gnp{margin:12px auto 4px;max-width:340px;text-align:center;font:inherit;font-size:14px;line-height:1.3}' +
    '.gnp-seg{display:flex;gap:0;border-radius:999px;padding:3px;background:rgba(127,127,127,.18);border:1px solid rgba(127,127,127,.35)}' +
    '.gnp-seg button{flex:1;min-width:0;border:0;border-radius:999px;padding:9px 10px;background:transparent;color:inherit;font:inherit;font-weight:700;cursor:pointer;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;opacity:.75}' +
    '.gnp-seg button[aria-pressed="true"]{background:rgba(255,255,255,.92);color:#111;opacity:1;box-shadow:0 1px 3px rgba(0,0,0,.25)}' +
    '.gnp-note{margin-top:6px;opacity:.7;font-size:12.5px}.gnp a{color:inherit;opacity:.8;text-decoration:underline;text-underline-offset:2px}';
  function addCss() {
    if (document.getElementById('gnp-css')) return;
    var s = document.createElement('style'); s.id = 'gnp-css'; s.textContent = css;
    (document.head || document.documentElement).appendChild(s);
  }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  function fill(slot) {
    var p = read(), using = GNP.using(), html;
    if (!p) {
      html = '<div class="gnp-note"><a href="' + esc(GNP.signInLink()) + '">Track your stats with a Game Night profile</a></div>';
    } else {
      html = '<div class="gnp-seg" role="group" aria-label="Play as">' +
        '<button type="button" data-gnp="0" aria-pressed="' + !using + '">Guest</button>' +
        '<button type="button" data-gnp="1" aria-pressed="' + using + '">' + esc(p.emoji + ' ' + p.name) + '</button></div>' +
        '<div class="gnp-note">' + (using ? 'This game will be saved to your stats.' : 'Guest games aren\u2019t saved. Pick your profile to save stats.') + '</div>';
    }
    var key = (p ? p.token.slice(0, 6) + using : 'none');
    if (slot.getAttribute('data-gnp-key') === key) return;
    slot.setAttribute('data-gnp-key', key);
    if (slot.classList) slot.classList.add('gnp');
    slot.innerHTML = html;
    var bs = slot.querySelectorAll('button[data-gnp]');
    for (var i = 0; i < bs.length; i++) bs[i].onclick = function (e) {
      e.preventDefault();
      var on = this.getAttribute('data-gnp') === '1', prof = read();
      GNP.use(on);
      var ins = document.querySelectorAll('input[data-gnp-name]'), input = ins[ins.length - 1];
      if (input && prof) {
        if (on && (!input.value || input.value === input.getAttribute('data-gnp-was'))) { input.value = prof.name.slice(0, input.maxLength > 0 ? input.maxLength : 16); input.setAttribute('data-gnp-was', input.value); try { input.dispatchEvent(new Event('input', { bubbles: true })); } catch (e2) { /* old browser */ } }
      }
    };
  }
  function paint() {
    var slots = document.querySelectorAll('.gnp-slot');
    if (!slots.length) return;
    addCss();
    for (var i = 0; i < slots.length; i++) fill(slots[i]);
  }
  GNP.paint = paint;
  function start() {
    paint();
    if (window.MutationObserver) new MutationObserver(function () { paint(); }).observe(document.body, { childList: true, subtree: true });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
  window.addEventListener('storage', function (e) { if (e.key === KEY || e.key === USE) { var s = document.querySelectorAll('.gnp-slot'); for (var i = 0; i < s.length; i++) s[i].removeAttribute('data-gnp-key'); paint(); } });
})();
