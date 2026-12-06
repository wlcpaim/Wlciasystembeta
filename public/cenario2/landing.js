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
    eye: svg('<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>'),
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
    '<ul class="l-grid">' + sales + '</ul>' +
    '<ul class="l-sys">' + sys + '</ul>' +
    '</header>' +
    '<section class="l-chart" aria-label="Grafico de leads e vendas de hoje">' +
    '<div class="l-ch-top"><span class="l-lg l-lg-v"><i></i>Vendas <b data-c="rev">R$ 0</b></span><span class="l-lg l-lg-l"><i></i>Leads <b data-c="leads">0</b></span>' +
    '<span class="l-sp"></span><span class="l-rng" data-c="rng">3h</span>' +
    '<button class="l-eye" type="button" aria-pressed="false" aria-label="Ver o periodo todo do dia" title="Periodo todo">' + I.eye + '</button></div>' +
    '<svg class="l-plot" viewBox="0 0 320 70" preserveAspectRatio="none" aria-hidden="true">' +
    '<defs><linearGradient id="l-g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#34f5a1" stop-opacity=".38"/><stop offset="1" stop-color="#34f5a1" stop-opacity="0"/></linearGradient></defs>' +
    '<g class="l-grid-l"><path d="M0 18H320M0 36H320M0 54H320"/></g>' +
    '<path class="l-leads" d=""/><path class="l-area" d="" fill="url(#l-g)"/><path class="l-line" d=""/></svg>' +
    '<div class="l-ch-bot"><small data-c="t0">00h</small><small data-c="t1">agora</small></div>' +
    '</section>';
  document.body.appendChild(frame);

  var foot = document.createElement('footer');
  foot.className = 'l-foot';
  foot.innerHTML = '<i class="l-logo">' + I.logo + '</i><b>TBOT$Workers.dev</b><span class="l-led l-main" role="status" aria-live="polite" aria-label="Sistema: aguardando" data-s="off"></span>';
  document.body.appendChild(foot);

  var main = foot.querySelector('.l-main');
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


  /* ---- grafico flutuante: vendas (R$ acumulado) + leads, zera 00:00 BRT ---- */
  var full = false, lastSeries = null;
  var chart = frame.querySelector('.l-chart'), eye = frame.querySelector('.l-eye');
  var plot = chart.querySelector('.l-plot');
  var W = 320, H = 70, PT = 8, PB = 6;
  function cum(a) { var s = 0; return a.map(function (v) { return (s += v); }); }
  function hh(ms) { var d = new Date(ms - 3 * 3600000); return ('0' + d.getUTCHours()).slice(-2) + ':' + ('0' + d.getUTCMinutes()).slice(-2); }
  function drawChart() {
    var sr = lastSeries; if (!sr || !sr.n) return;
    var n = sr.n, from = full ? 0 : Math.max(0, n - 18), len = n - from;
    var rev = cum(sr.rev).slice(from), lds = cum(sr.leads).slice(from);
    var mr = Math.max(rev[len - 1], 1), ml = Math.max(lds[len - 1], 1);
    var X = function (i) { return len <= 1 ? W : (i / (len - 1)) * W; };
    var Y = function (v, m) { return H - PB - (v / m) * (H - PT - PB); };
    var line = function (arr, m) { return arr.map(function (v, i) { return (i ? 'L' : 'M') + X(i).toFixed(1) + ' ' + Y(v, m).toFixed(1); }).join(''); };
    var lr = line(rev, mr);
    plot.querySelector('.l-line').setAttribute('d', len > 1 ? lr : 'M0 ' + Y(0, 1) + 'L' + W + ' ' + Y(0, 1));
    plot.querySelector('.l-area').setAttribute('d', len > 1 ? lr + 'L' + W + ' ' + H + 'L0 ' + H + 'Z' : '');
    plot.querySelector('.l-leads').setAttribute('d', len > 1 ? line(lds, ml) : '');
    var up = rev[len - 1] > 0;
    chart.dataset.up = up ? '1' : '0';
    var tot = cum(sr.rev)[n - 1], tl = cum(sr.leads)[n - 1];
    chart.querySelector('[data-c="rev"]').textContent = brl2.format(tot);
    chart.querySelector('[data-c="leads"]').textContent = int.format(tl);
    chart.querySelector('[data-c="rng"]').textContent = full ? 'DIA' : '3H';
    var t0 = lastSeries.since + from * sr.step;
    chart.querySelector('[data-c="t0"]').textContent = full ? '00:00' : hh(t0);
    chart.querySelector('[data-c="t1"]').textContent = 'agora';
  }
  eye.addEventListener('click', function () {
    full = !full;
    eye.setAttribute('aria-pressed', full ? 'true' : 'false');
    eye.setAttribute('aria-label', full ? 'Ver ultimas 3 horas' : 'Ver o periodo todo do dia');
    drawChart();
  });

  var lastData = 0;
  function offline() {
    setMain('down');
    SYS.forEach(function (m) { setSys(m.k, 'down', 'OFF'); });
  }

  window.addEventListener('scene:data', function (e) {
    lastData = Date.now();
    var d = e.detail || {}, t = d.today, h = d.health;
    ['started', 'pix', 'conv', 'vip', 'blocked', 'timeout', 'revenue'].forEach(function (k) { put(k, t ? t[k] : NaN); });
    if (t && t.series) { lastSeries = t.series; lastSeries.since = Date.parse(t.since); drawChart(); }
    if (!h) return; // sem dados de saude nesta leitura: mantem o estado atual (nao pisca)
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
    var wait = lastData ? 30000 : 14000;
    if (Date.now() - (lastData || loadedAt) > wait) offline();
  }, 3000);
  var loadedAt = Date.now();

  // Voltou para a aba depois de um tempo: roda o preload de novo e so libera com a checagem real.
  var hiddenAt = 0, pl = document.getElementById('preloader');
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) { hiddenAt = Date.now(); return; }
    if (!hiddenAt || Date.now() - hiddenAt < 10000 || !pl) return;
    if (!(window.SceneConnector && window.SceneConnector.enabled)) return;
    var txt = document.getElementById('preloader-text');
    if (txt) txt.innerHTML = 'Checking<span class="pl-dots"><i>.</i><i>.</i><i>.</i></span>';
    pl.classList.remove('is-done');
    var done = false;
    var end = function () { if (done) return; done = true; pl.classList.add('is-done'); };
    window.addEventListener('scene:data', function () { setTimeout(end, 350); }, { once: true });
    setTimeout(end, 10000);
  });
})();
