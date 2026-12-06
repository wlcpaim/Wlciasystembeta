/* Motor de comportamento v3: Lead spawna no Spawn Point -> caminha até recepção (path inteligente, sem atravessar assets) ->
 * saudação do bot -> se responder vai até o bot, senta, diálogo -> timeout vai pro sofá/TV -> reply/remarketing volta mesa ->
 * pagamento -> escada -> VIP. Porta=portal, escada=andar. Depth por Y. Transparência de andares + botão olho.
 * Os "personas" do cenário são os LADOS de um mesmo personagem; aqui cada lado vira um frame do ator.
 * API: SceneBehavior.start() | .stop() | .state() | .config   (URL: ?fast=3 acelera, ?auto=1 inicia sozinho)
 */
(function () {
  'use strict';
  var E = window.SceneEngine, EL = window.__SCENE_ELEMENTS__;
  if (!E || !EL) return;
  var q = new URLSearchParams(location.search);
  var FAST = Math.max(0.2, Number(q.get('fast')) || 1);

  var CFG = {
    gap: 190,            // distância pé-a-pé quando conversam (px de mundo)
    entrySpeed: 1500,    // lead entrando (px/s)
    walkSpeed: 380,      // lead depois que a agente vem
    agentSpeed: 430,
    settleSpeed: 220,    // ajuste fino final da agente
    wanderSpeed: 300,
    agentRange: 1900,    // a agente sai ao encontro quando o lead chega a esta distância
    contactSlack: 50,
    lineMs: 1500,
    turnStepMs: 110,     // tempo por passo ao girar no lugar (mostra a transição entre lados)
    followK: 0.42,
    wander: { left: 1300, right: 1300, up: 500, down: 900, min: 350, max: 900, pauseMin: 500, pauseMax: 1400 },
    lines: [
      ['agent', 'Oi! Que bom te ver por aqui 😊'],
      ['lead', 'Oi! Vi o anúncio e quis saber mais.'],
      ['agent', 'Claro! Já te explico como funciona.'],
      ['lead', 'Perfeito, pode falar.'],
      ['agent', 'Um instante que já te mostro tudo…'],
      ['lead', 'Fico no aguardo!'],
    ],
  };
  var T = function (ms) { return ms / FAST; };
  var V = function (v) { return v * FAST; };

  /* ---------- direções (tela): 0=E 1=SE 2=S 3=SW 4=W 5=NW 6=N 7=NE ---------- */
  var DIRS = ['E', 'SE', 'S', 'SW', 'W', 'NW', 'N', 'NE'];
  var dvec = function (i) { var a = i * Math.PI / 4; return { x: Math.cos(a), y: Math.sin(a) }; };
  var opp = function (i) { return (i + 4) % 8; };
  function ringDelta(a, b) { var d = ((b - a) % 8 + 8) % 8; return d > 4 ? d - 8 : d; } // -3..4 (menor giro)
  function dirFrom(dx, dy, cur) {
    var a = Math.atan2(dy, dx) * 180 / Math.PI;
    if (cur != null) { var d = ((a - cur * 45) % 360 + 540) % 360 - 180; if (Math.abs(d) <= 27) return cur; } // histerese
    return ((Math.round(a / 45) % 8) + 8) % 8;
  }

  /* ---------- frames: cada "persona" do cenário é um lado ---------- */
  function num(m) { var r = /(\d+)(?:_\d+)*\.png$/.exec(m.name || ''); return r ? r[1] : ''; }
  function frames(category) {
    var by = {};
    E.list(category).forEach(function (m) { var e = EL.get(m.id); if (e) by[num(m)] = { entry: e, flip: false }; });
    return by;
  }
  function flipOf(f) { return f ? { entry: f.entry, flip: !f.flip } : f; }
  function tableLead() { // 01 S, 02 SE, 03 E, 04 NE, 05 N, 06 NW, 07 W, 08 SW
    var f = frames('lead'), t = [];
    t[2] = f['01']; t[1] = f['02']; t[0] = f['03']; t[7] = f['04']; t[6] = f['05']; t[5] = f['06']; t[4] = f['07']; t[3] = f['08'];
    return t;
  }
  function tableAgent() { // só há 3 lados (01 frente, 02 3/4 direita, 05 costas): o resto é espelho/aproximação
    var f = frames('agent'), t = [];
    t[2] = f['01']; t[1] = f['02']; t[3] = flipOf(f['02']); t[0] = f['02']; t[4] = flipOf(f['02']);
    t[6] = f['05']; t[7] = f['05']; t[5] = flipOf(f['05']);
    return t;
  }

  /* ---------- ator ---------- */
  function Actor(name, table, x, y) { this.name = name; this.table = table; this.x = x; this.y = y; this.dir = 2; this.shown = null; this.visible = false; this.bubble = null; this.turnT = 0; }
  Actor.prototype.draw = function () {
    var f = this.table[this.dir];
    if (this.shown && (!this.visible || this.shown.entry !== f.entry)) this.shown.entry.el.classList.add('is-hidden');
    if (!this.visible) { this.shown = null; return; }
    var el = f.entry.el, it = f.entry.item;
    el.classList.remove('is-hidden');
    el.style.left = (this.x - it.width / 2) + 'px';
    el.style.top = (this.y - it.height) + 'px';
    el.style.transition = 'none';
    el.style.transform = f.flip ? 'scaleX(-1)' : '';
    el.style.zIndex = String(20000 + Math.round(this.y / 8));
    this.shown = f;
    if (this.bubble) { this.bubble.style.left = this.x + 'px'; this.bubble.style.top = (this.y - it.height - 30) + 'px'; }
  };
  Actor.prototype.say = function (text) {
    if (!this.bubble) { this.bubble = document.createElement('div'); this.bubble.className = 'sb-bubble'; document.getElementById('world').appendChild(this.bubble); }
    this.bubble.textContent = text; this.draw();
  };
  Actor.prototype.hush = function () { if (this.bubble) { this.bubble.remove(); this.bubble = null; } };
  // gira no lugar passo a passo (8 lados); true enquanto ainda está girando
  Actor.prototype.turnTo = function (want, dtMs) {
    if (this.dir === want) { this.turnT = 0; return false; }
    this.turnT += dtMs;
    if (this.turnT >= T(CFG.turnStepMs)) { this.turnT = 0; var d = ringDelta(this.dir, want); this.dir = (this.dir + (d > 0 ? 1 : -1) + 8) % 8; }
    return this.dir !== want;
  };
  // anda até (tx,ty); devolve a distância restante
  Actor.prototype.walk = function (tx, ty, speed, dt) {
    var dx = tx - this.x, dy = ty - this.y, dist = Math.hypot(dx, dy);
    if (dist < 0.01) return 0;
    var want = dirFrom(dx, dy, this.dir), diff = Math.abs(ringDelta(this.dir, want));
    if (diff > 1) { if (this.turnTo(want, dt * 1000)) return dist; } else this.dir = want;
    var step = Math.min(dist, V(speed) * dt);
    this.x += dx / dist * step; this.y += dy / dist * step;
    return dist - step;
  };

  /* ---------- estado ---------- */
  var B = { phase: 'idle', lead: null, agent: null, t: 0, follow: true, log: { lead: [], agent: [] }, route: null, gapNow: null };
  var leadM = E.list('lead')[0];
  var spawn = leadM && leadM.spawn || { x: 0, y: 0 };
  var route = (leadM && leadM.route && leadM.route[0]) || null;
  var agentFrames = E.list('agent');
  var homeM = agentFrames[Math.floor(agentFrames.length / 2)] || agentFrames[0];
  var home = homeM ? { x: homeM.axis.x, y: homeM.axis.y } : { x: spawn.x, y: spawn.y - 1500 };
  var exit = route ? { x: route.x, y: route.y } : { x: home.x, y: home.y + 1400 };

  // esconde todos os frames (eles são só "folhas de sprites"); os atores os reutilizam
  E.list('lead').concat(E.list('agent')).forEach(function (m) { var e = EL.get(m.id); if (e) e.el.classList.add('is-hidden'); });
  var tLead = tableLead(), tAgent = tableAgent();
  function missing(t) { for (var i = 0; i < 8; i++) if (!t[i]) return true; return false; }
  if (missing(tLead) || missing(tAgent)) { console.warn('[SceneBehavior] faltam frames de persona'); return; }

  function track(a) { var L = B.log[a.name], last = L[L.length - 1]; if (last !== a.dir) L.push(a.dir); if (L.length > 400) L.shift(); }
  function resetActors() {
    if (B.lead) B.lead.hush(); if (B.agent) B.agent.hush();
    [B.lead, B.agent].forEach(function (a) { if (a && a.shown) a.shown.entry.el.classList.add('is-hidden'); });
    B.lead = new Actor('lead', tLead, spawn.x, spawn.y); B.lead.dir = 6;
    B.agent = new Actor('agent', tAgent, home.x, home.y); B.agent.visible = true;
    B.log = { lead: [], agent: [] }; B.t = 0; B.contact = null; B.wander = null;
  }
  resetActors(); B.agent.draw();

  function start() {
    resetActors(); B.lead.visible = true; B.phase = 'enter'; B.follow = true; ui.follow.checked = true;
    B.lead.draw(); B.agent.draw(); dispatch('lead:enter');
  }
  function stop() { resetActors(); B.phase = 'idle'; B.agent.draw(); }
  function dispatch(n, d) { window.dispatchEvent(new CustomEvent('scene:' + n, { detail: d || {} })); }

  /* ---------- fases ---------- */
  function update(dt) {
    var L = B.lead, A = B.agent, p = B.phase;
    if (p === 'enter') {
      var dist = Math.hypot(A.x - L.x, A.y - L.y), engaged = dist <= CFG.agentRange;
      L.walk(exit.x, exit.y, engaged ? CFG.walkSpeed : CFG.entrySpeed, dt);
      if (engaged) {
        A.walk(L.x, L.y, CFG.agentSpeed, dt);
        if (Math.hypot(A.x - L.x, A.y - L.y) <= CFG.gap + CFG.contactSlack) {
          var d = dirFrom(A.x - L.x, A.y - L.y); // do lead para a agente
          var v = dvec(d);
          B.contact = { d: d, tx: L.x + v.x * CFG.gap, ty: L.y + v.y * CFG.gap };
          B.phase = 'settle'; dispatch('agent:contact');
        }
      }
    } else if (p === 'settle') {
      var c = B.contact, rest = A.walk(c.tx, c.ty, CFG.settleSpeed, dt);
      var leadTurning = L.turnTo(c.d, dt * 1000);
      if (rest < 0.01 && !leadTurning) {
        A.x = c.tx; A.y = c.ty;
        if (!A.turnTo(opp(c.d), dt * 1000)) { B.phase = 'dialogue'; B.t = 0; dispatch('dialogue:start'); }
      }
    } else if (p === 'dialogue') {
      B.t += dt * 1000 * FAST;
      var i = Math.min(CFG.lines.length - 1, Math.floor(B.t / CFG.lineMs)), ln = CFG.lines[i];
      L.hush(); A.hush(); (ln[0] === 'lead' ? L : A).say(ln[1]);
      if (B.t >= CFG.lines.length * CFG.lineMs) {
        L.hush(); A.hush();
        var m = { x: (L.x + A.x) / 2, y: (L.y + A.y) / 2 };
        B.wander = { c: m, lead: { s: 'pause', t: 0, until: 300 }, agent: { s: 'pause', t: 0, until: 700 } };
        B.phase = 'wander'; dispatch('dialogue:timeout');
      }
    } else if (p === 'wander') {
      wander(L, B.wander.lead, dt); wander(A, B.wander, dt, B.wander.agent);
    }
    track(L); track(A);
    L.draw(); A.draw();
  }

  function rnd(a, b) { return a + Math.random() * (b - a); }
  function wander(actor, st, dt, st2) {
    st = st2 || st; var W = CFG.wander, c = B.wander.c;
    if (st.s === 'pause') {
      st.t += dt * 1000;
      if (st.t >= T(st.until)) {
        // prefere um lado diferente do atual para exercitar as transições
        var idx = Math.random() < 0.85 ? (actor.dir + 1 + Math.floor(Math.random() * 7)) % 8 : Math.floor(Math.random() * 8);
        var v = dvec(idx), dist = rnd(W.min, W.max), tx = actor.x + v.x * dist, ty = actor.y + v.y * dist;
        tx = Math.max(c.x - W.left, Math.min(c.x + W.right, tx)); ty = Math.max(c.y - W.up, Math.min(c.y + W.down, ty));
        if (Math.hypot(tx - actor.x, ty - actor.y) < 150) { st.t = st.until - 50; return; }
        st.s = 'walk'; st.tx = tx; st.ty = ty;
      }
    } else if (actor.walk(st.tx, st.ty, CFG.wanderSpeed, dt) < 0.01) { st.s = 'pause'; st.t = 0; st.until = rnd(W.pauseMin, W.pauseMax); }
  }

  /* ---------- câmera ---------- */
  var cam = window.__SCENE_CAMERA__;
  function follow(dt) {
    if (!cam || !B.follow || B.phase === 'idle') return;
    var L = B.lead, A = B.agent, g = cam.get(), st = document.getElementById('stage');
    var engaged = B.phase !== 'enter' || Math.hypot(A.x - L.x, A.y - L.y) <= CFG.agentRange;
    var mx = engaged ? (L.x + A.x) / 2 : L.x, my = (engaged ? (L.y + A.y) / 2 : L.y) - 200;
    var k = g.k + (CFG.followK - g.k) * Math.min(1, dt * 2.5), f = Math.min(1, dt * 3);
    var tx = st.clientWidth / 2 - mx * k, ty = st.clientHeight / 2 - my * k;
    cam.set(g.x + (tx - g.x) * f, g.y + (ty - g.y) * f, k);
  }

  /* ---------- loop ---------- */
  var last = performance.now();
  function frame(now) {
    var dt = Math.min(0.1, (now - last) / 1000); last = now;
    if (B.phase !== 'idle') { update(dt); follow(dt); }
    ui.status();
    requestAnimationFrame(frame);
  }

  /* ---------- UI de teste ---------- */
  var css = document.createElement('style');
  css.textContent = '.sb-bubble{position:absolute;transform:translate(-50%,-100%);z-index:60000;background:#fff;color:#111;font:600 54px/1.2 system-ui,sans-serif;padding:20px 32px;border-radius:40px;max-width:900px;width:max-content;text-align:center;box-shadow:0 6px 30px rgba(0,0,0,.35);pointer-events:none}' +
    '.sb-panel{position:fixed;left:12px;bottom:12px;z-index:99999;background:rgba(10,12,10,.88);color:#eee;font:13px system-ui,sans-serif;padding:10px 12px;border-radius:12px;display:flex;flex-direction:column;gap:8px;min-width:220px}' +
    '.sb-panel button{background:#2f7d4f;color:#fff;border:0;border-radius:8px;padding:9px 12px;font:600 14px system-ui;cursor:pointer}.sb-panel button.alt{background:#394039}' +
    '.sb-panel .row{display:flex;gap:6px;align-items:center}.sb-panel code{color:#9fe3b6}';
  document.head.appendChild(css);
  var panel = document.createElement('div'); panel.className = 'sb-panel';
  panel.innerHTML = '<div class="row"><button id="sb-start">▶ Start (novo lead)</button><button id="sb-stop" class="alt">■</button></div>' +
    '<label class="row"><input id="sb-follow" type="checkbox" checked> Seguir câmera</label><div id="sb-info"></div>';
  document.body.appendChild(panel);
  var ui = {
    follow: panel.querySelector('#sb-follow'), info: panel.querySelector('#sb-info'),
    status: function () {
      var L = B.lead, A = B.agent;
      ui.info.innerHTML = 'fase: <code>' + B.phase + '</code><br>lead: <code>' + (L && L.visible ? DIRS[L.dir] : '—') + '</code> · agente: <code>' + (A ? DIRS[A.dir] : '—') + '</code>';
    },
  };
  panel.querySelector('#sb-start').onclick = start;
  panel.querySelector('#sb-stop').onclick = stop;
  ui.follow.onchange = function () { B.follow = ui.follow.checked; };
  var stg = document.getElementById('stage');
  ['pointerdown', 'wheel'].forEach(function (ev) { stg.addEventListener(ev, function () { B.follow = false; ui.follow.checked = false; }, { passive: true }); });
  window.addEventListener('keydown', function (e) { if (e.key === 's' || e.key === 'S') start(); });

  /* ---------- integração com dados reais: cada lead novo do connector vira uma entrada ---------- */
  var origSpawn = E.spawnMotor, origCall = E.call;
  function isLead(id) { var m = E.get(id); return m && m.category === 'lead'; }
  E.spawnMotor = E.spawnLead = function (id, r) { if (isLead(id)) { if (B.phase === 'idle') start(); return; } return origSpawn(id, r); };
  E.call = function (id, ev, p) { if (isLead(id) && (ev === 'spawn' || ev === 'despawn')) { if (ev === 'spawn' && B.phase === 'idle') start(); return; } return origCall(id, ev, p); };

  window.SceneBehavior = {
    start: start, stop: stop, config: CFG, dirs: DIRS,
    state: function () {
      var L = B.lead, A = B.agent;
      return { phase: B.phase, contact: B.contact, lead: L && { x: L.x, y: L.y, dir: DIRS[L.dir] }, agent: A && { x: A.x, y: A.y, dir: DIRS[A.dir] },
        dist: L && A ? Math.hypot(L.x - A.x, L.y - A.y) : null, log: { lead: B.log.lead.map(function (i) { return DIRS[i]; }), agent: B.log.agent.map(function (i) { return DIRS[i]; }) } };
    },
  };
  window.addEventListener('scene:ready', function () { if (q.get('auto') === '1') setTimeout(start, 300); }, { once: true });
  requestAnimationFrame(frame);
})();
