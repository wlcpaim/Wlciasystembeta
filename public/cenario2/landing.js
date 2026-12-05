/* Header + modal do funil do dia. Le os dados de "scene:data" (connector.js -> /api/cenario -> today). */
(function () {
  'use strict';
  var brl = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
  var int = new Intl.NumberFormat('pt-BR');
  var svg = function (d) { return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + d + '</svg>'; };
  var I = {
    logo: svg('<path d="M3 17l6-6 4 4 8-8"/><path d="M15 7h6v6"/>'),
    funnel: svg('<path d="M3 4h18l-7 8v6l-4 2v-8z"/>'),
    close: svg('<path d="M18 6L6 18M6 6l12 12"/>'),
    money: svg('<rect x="2" y="6" width="20" height="12" rx="2"/><circle cx="12" cy="12" r="2.5"/><path d="M6 12h.01M18 12h.01"/>'),
    leads: svg('<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M19 8v6M22 11h-6"/>'),
    timeout: svg('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>'),
    out: svg('<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="M16 17l5-5-5-5M21 12H9"/>'),
    vip: svg('<path d="M3 8l4.5 4L12 5l4.5 7L21 8l-2 11H5z"/>')
  };
  var cell = function (cls, icon, key, label) {
    return '<div class="l-cell ' + cls + '"><span class="l-ico">' + icon + '</span><strong data-k="' + key + '">—</strong><small>' + label + '</small></div>';
  };
  var frame = document.createElement('div');
  frame.className = 'l-frame';
  frame.innerHTML =
    '<div class="l-back" data-close></div>' +
    '<header class="l-head"><div class="l-brand"><i>' + I.logo + '</i>WLC IA</div>' +
    '<button class="l-btn" type="button" aria-haspopup="dialog" aria-expanded="false" aria-controls="l-sheet" aria-label="Abrir funil do dia"><span class="l-dot" data-s="off"></span>' + I.funnel + 'Hoje</button></header>' +
    '<section class="l-sheet" id="l-sheet" role="dialog" aria-label="Funil de hoje">' +
    '<div class="l-top"><b><span class="l-dot" data-s="off"></span>Hoje</b><button class="l-x" type="button" aria-label="Fechar" data-close>' + I.close + '</button></div>' +
    '<div class="l-rev"><span class="l-ico">' + I.money + '</span><div><small>Receita</small><strong data-k="revenue">—</strong></div></div>' +
    '<div class="l-grid">' +
    cell('l-c-lead', I.leads, 'started', 'Leads') +
    cell('l-c-time', I.timeout, 'timeout', 'Timeout') +
    cell('l-c-out', I.out, 'blocked', 'Saiu') +
    cell('l-c-vip', I.vip, 'vip', 'Vip') +
    '</div></section>';
  document.body.appendChild(frame);

  var btn = frame.querySelector('.l-btn');
  var dots = frame.querySelectorAll('.l-dot');
  function setOpen(open) {
    frame.classList.toggle('l-open', open);
    btn.setAttribute('aria-expanded', open ? 'true' : 'false');
  }
  btn.addEventListener('click', function () { setOpen(!frame.classList.contains('l-open')); });
  frame.addEventListener('click', function (e) { if (e.target.closest('[data-close]')) setOpen(false); });
  window.addEventListener('keydown', function (e) { if (e.key === 'Escape') setOpen(false); });

  var shown = {};
  function tween(el, key, to, fmt) {
    var from = shown[key] || 0, t0 = performance.now();
    shown[key] = to;
    (function run(t) {
      var p = Math.min(1, (t - t0) / 700), v = from + (to - from) * (1 - Math.pow(1 - p, 3));
      el.textContent = fmt(key === 'revenue' ? v : Math.round(v));
      if (p < 1) requestAnimationFrame(run);
    })(t0);
  }
  function put(key, value) {
    var el = frame.querySelector('[data-k="' + key + '"]');
    if (!el) return;
    if (typeof value !== 'number' || !isFinite(value)) { el.textContent = '—'; delete shown[key]; return; }
    if (shown[key] === value) return;
    tween(el, key, value, key === 'revenue' ? brl.format.bind(brl) : int.format.bind(int));
  }
  function state(s) { dots.forEach(function (d) { d.dataset.s = s; }); }

  window.addEventListener('scene:data', function (e) {
    var t = e.detail && e.detail.today;
    state(t ? 'live' : 'retry');
    ['started', 'timeout', 'blocked', 'vip', 'revenue'].forEach(function (k) { put(k, t ? t[k] : NaN); });
  });
  // Conector desligado (ex.: aberto por file://) ou sem resposta: mostra o estado sem dados.
  setTimeout(function () { if (!shown.started && !shown.revenue) state(window.SceneConnector && window.SceneConnector.enabled ? 'retry' : 'off'); }, 4000);
})();
