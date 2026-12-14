/* Friend or Faux — shared by the TV page and the phone page. */
(function () {
  'use strict';
  var G = window.Game = {};
  var R = window.Rules;

  G.TITLE = 'Friend or Faux';
  // Goes up with every change; CHANGELOG.md says what each one was.
  G.VERSION = '1.3.0';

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
