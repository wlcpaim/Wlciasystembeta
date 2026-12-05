(function(){
  var cfg = window.__SCENE_CONNECTION__ || { enabled: false };
  var q = new URLSearchParams(location.search);
  var endpoint = q.get('api') || cfg.endpoint || '/api/cenario';
  var online = /^https?:$/.test(location.protocol);
  var enabled = q.has('live') ? q.get('live') !== '0' : !!cfg.enabled && online;
  var pill = document.getElementById('live-pill'), money = document.getElementById('live-revenue');
  var brl = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
  var bound = new Map(), timer = 0, ctrl = null, stopped = false, shown = 0;
  function status(state, text){ if (!pill) return; pill.hidden = false; pill.dataset.state = state; pill.lastChild.textContent = text; }
  function leads(){ return (window.SceneEngine ? window.SceneEngine.list('lead') : []).filter(function(m){ return !!m.spawn; }); }
  function sync(list){
    var seen = new Set(list.map(function(l){ return l.id; }));
    bound.forEach(function(motor, id){ if (!seen.has(id)) { window.SceneEngine.call(motor, 'despawn'); bound.delete(id); } });
    var used = new Set(bound.values());
    list.forEach(function(l){
      if (bound.has(l.id)) return;
      var free = leads().find(function(m){ return !used.has(m.id); });
      if (!free) return;
      used.add(free.id); bound.set(l.id, free.id); window.SceneEngine.spawnMotor(free.id);
    });
  }
  function count(to){
    if (!money) return; money.hidden = false;
    var from = shown, t0 = performance.now();
    (function run(t){ var p = Math.min(1, (t - t0) / 900); shown = from + (to - from) * (1 - Math.pow(1 - p, 3)); money.textContent = brl.format(shown); if (p < 1) requestAnimationFrame(run); })(t0);
  }
  async function poll(){
    if (stopped) return;
    var next = cfg.pollMs || 3000;
    try {
      ctrl = new AbortController();
      var res = await fetch(endpoint, { cache: 'no-store', signal: ctrl.signal });
      if (!res.ok) throw new Error(String(res.status));
      var data = await res.json();
      if (Array.isArray(data.leads)) sync(data.leads);
      if (typeof data.revenue === 'number') count(data.revenue);
      window.dispatchEvent(new CustomEvent('scene:data', { detail: data }));
      status('live', 'Ao vivo');
    } catch (e) {
      if (stopped || (e && e.name === 'AbortError')) return;
      status('retry', 'Reconectando…'); next = cfg.retryMs || 8000;
    }
    if (!stopped) timer = setTimeout(poll, next);
  }
  function start(){
    if (!enabled) { status('demo', 'Modo demonstração'); return; }
    status('retry', 'Conectando…');
    document.addEventListener('visibilitychange', function(){
      if (cfg.pauseWhenHidden === false) return;
      clearTimeout(timer);
      if (document.hidden) { if (ctrl) ctrl.abort(); } else poll();
    });
    poll();
  }
  window.SceneConnector = { endpoint: endpoint, enabled: enabled, stop: function(){ stopped = true; clearTimeout(timer); if (ctrl) ctrl.abort(); } };
  window.addEventListener('scene:ready', start, { once: true });
})();