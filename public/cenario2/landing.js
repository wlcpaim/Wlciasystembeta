/* Header fixo e compacto (sem menu): marca + LED neon do sistema + funil do dia + saude (bots/apis/gateway).
   Dados: evento "scene:data" (connector.js -> /api/cenario): today{started,pix,conv,vip,blocked,timeout,revenue} e health{level,bots,apis,gateway}. */
(function () {
  'use strict';
  var brl = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 });
  var brl2 = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
  var int = new Intl.NumberFormat('pt-BR');
  var pct = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 0, maximumFractionDigits: 1 });
  var svg = function (d) { return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + d + '</svg>'; };
  var I = {
    logo: svg('<path d="M3 17l6-6 4 4 8-8"/><path d="M15 7h6v6"/>'),
    leads: svg('<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M19 8v6M22 11h-6"/>'),
    pix: svg('<path d="M12 2.5l9.5 9.5-9.5 9.5L2.5 12z"/><path d="M8.5 12l3.5-3.5 3.5 3.5-3.5 3.5z"/>'),
    conv: svg('<path d="M19 5L5 19"/><circle cx="7" cy="7" r="2.2"/><circle cx="17" cy="17" r="2.2"/>'),
    vip: svg('<path d="M3 8l4.5 4L12 5l4.5 7L21 8l-2 11H5z"/>'),
    out: svg('<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="M16 17l5-5-5-5M21 12H9"/>'),
    tout: svg('<circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.5 1.5M9.5 2.5h5"/>'),
    bots: svg('<rect x="4" y="8" width="16" height="12" rx="3.5"/><path d="M12 8V5"/><circle cx="12" cy="3.6" r="1.1"/><path d="M9 13.5v1.2M15 13.5v1.2"/>'),
    agnt: svg('<rect x="7" y="7" width="10" height="10" rx="2.2"/><path d="M9.5 3v4M14.5 3v4M9.5 17v4M14.5 17v4M3 9.5h4M3 14.5h4M17 9.5h4M17 14.5h4"/>'),
    gway: svg('<path d="M12 3l8 3v5.5c0 4.6-3.3 8-8 9.5-4.7-1.5-8-4.9-8-9.5V6z"/><path d="M9 12l2.2 2.2L15.5 10"/>')
  };

  // abreviacoes: key = chave do dado, ab = rotulo curto, full = nome acessivel
  var SALES = [
    { k: 'started', c: 'lead', i: 'leads', ab: 'Leads', full: 'Leads de hoje' },
    { k: 'pix', c: 'pix', i: 'pix', ab: 'Pix', full: 'Pix gerados hoje' },
    { k: 'conv', c: 'conv', i: 'conv', ab: 'Conv', full: 'Conversao lead para VIP' },
    { k: 'vip', c: 'vip', i: 'vip', ab: 'VIP', full: 'VIPs (pagaram) hoje' },
    { k: 'blocked', c: 'out', i: 'out', ab: 'Saiu', full: 'Leads que sairam (bloquearam)' },
    { k: 'timeout', c: 'tout', i: 'tout', ab: 'T.out', full: 'Leads em timeout' }
  ];
  var SYS = [
    { k: 'bots', i: 'bots', ab: 'Bots', full: 'Bots conectados' },
    { k: 'agnt', i: 'agnt', ab: 'Agnt', full: 'Agentes (APIs) conectados' },
    { k: 'gway', i: 'gway', ab: 'G.Way', full: 'Gateway de pagamento' }
  ];

  var sales = SALES.map(function (m) {
    return '<li class="l-m l-c-' + m.c + '" title="' + m.full + '" aria-label="' + m.full + '"><span class="l-ico">' + I[m.i] + '</span><strong data-k="' + m.k + '">—</strong><small>' + m.ab + '</small></li>';
  }).join('');
  var sys = SYS.map(function (m) {
    return '<li class="l-s" data-s="off" data-sk="' + m.k + '" title="' + m.full + '" aria-label="' + m.full + '"><span class="l-ico">' + I[m.i] + '</span><small>' + m.ab + '</small><strong data-k="' + m.k + '">—</strong><i class="l-led" aria-hidden="true"></i></li>';
  }).join('');

  var frame = document.createElement('div');
  frame.className = 'l-frame';
  frame.innerHTML =
    '<header class="l-head" data-s="off">' +
    '<div class="l-row"><div class="l-brand"><i class="l-logo">' + I.logo + '</i><b>TBOT$Workers.dev</b></div>' +
    '<div class="l-right"><span class="l-rev" title="Receita de hoje" aria-label="Receita de hoje"><strong data-k="revenue">—</strong></span>' +
    '<span class="l-led l-main" role="status" aria-live="polite" aria-label="Sistema: aguardando" data-s="off"></span></div></div>' +
    '<ul class="l-grid">' + sales + '</ul>' +
    '<ul class="l-sys">' + sys + '</ul>' +
    '</header>';
  document.body.appendChild(frame);

  var main = frame.querySelector('.l-main');
  var head = frame.querySelector('.l-head');
  var MAIN_TXT = { ok: 'Sistema ok', warn: 'Sistema parcial', down: 'Sistema offline', off: 'Aguardando' };

  function setMain(s) {
    head.dataset.s = s;
    main.dataset.s = s;
    main.setAttribute('aria-label', MAIN_TXT[s] || MAIN_TXT.off);
  }
  function setSys(k, s, text) {
    var el = frame.querySelector('[data-sk="' + k + '"]');
    if (!el) return;
    el.dataset.s = s;
    el.querySelector('strong').textContent = text;
  }

  var shown = {};
  function tween(el, key, to, fmt) {
    var from = shown[key] || 0, t0 = performance.now();
    shown[key] = to;
    (function run(t) {
      var p = Math.min(1, (t - t0) / 700), v = from + (to - from) * (1 - Math.pow(1 - p, 3));
      el.textContent = fmt(key === 'revenue' || key === 'conv' ? v : Math.round(v));
      if (p < 1) requestAnimationFrame(run);
    })(t0);
  }
  var FMT = { revenue: function (v) { return brl.format(v); }, conv: function (v) { return pct.format(v) + '%'; } };
  function put(key, value) {
    var el = frame.querySelector('.l-grid [data-k="' + key + '"], .l-rev [data-k="' + key + '"]');
    if (!el) return;
    if (typeof value !== 'number' || !isFinite(value)) { el.textContent = '—'; delete shown[key]; return; }
    if (shown[key] === value) return;
    tween(el, key, value, FMT[key] || int.format.bind(int));
  }
  frame.querySelector('.l-rev').title = 'Receita de hoje';

  var lastData = 0;
  function offline() {
    setMain('down');
    SYS.forEach(function (m) { setSys(m.k, 'down', 'OFF'); });
  }

  window.addEventListener('scene:data', function (e) {
    lastData = Date.now();
    var d = e.detail || {}, t = d.today, h = d.health;
    ['started', 'pix', 'conv', 'vip', 'blocked', 'timeout', 'revenue'].forEach(function (k) { put(k, t ? t[k] : NaN); });
    if (!h) { setMain('warn'); return; }
    // Verde: tudo ok | Laranja: algo caiu / incompleto | Vermelho: nenhum bot/API (sistema offline)
    setMain(h.level === 'ok' ? 'ok' : h.level === 'warn' ? 'warn' : 'down');
    var b = h.bots || { on: 0, total: 0 }, a = h.apis || { on: 0, total: 0 };
    setSys('bots', b.total === 0 || b.on === 0 ? 'down' : b.on < b.total ? 'warn' : 'ok', b.on + '/' + b.total);
    setSys('agnt', a.total === 0 || a.on === 0 ? 'down' : a.on < a.total ? 'warn' : 'ok', a.on + '/' + a.total);
    setSys('gway', h.gateway === 'ok' ? 'ok' : h.gateway === 'warn' ? 'warn' : 'down', h.gateway === 'ok' ? 'OK' : h.gateway === 'warn' ? '!' : 'OFF');
  });

  // Sem resposta da API (queda de rede/servidor): vermelho. Conector desligado (file://): cinza.
  setInterval(function () {
    var live = window.SceneConnector && window.SceneConnector.enabled;
    if (!live) return;
    var wait = lastData ? 20000 : 8000;
    if (Date.now() - (lastData || loadedAt) > wait) offline();
  }, 3000);
  var loadedAt = Date.now();
})();
