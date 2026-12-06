(function(){
  const manifest = window.__SCENE_ENGINE__ || { motors: [], floor: { tile: { width: 160, height: 80 }, origin: { x: 0, y: 0 } } };
  const t = manifest.floor.tile, o = manifest.floor.origin, hw = t.width / 2, hh = t.height / 2;
  const motors = new Map(manifest.motors.map(m => [m.id, m]));
  const listeners = new Map();
  function pixelToTile(x, y){ const dx = (x - o.x) / hw, dy = (y - o.y) / hh; return { col: Math.floor((dy + dx) / 2), row: Math.floor((dy - dx) / 2), x: Math.round(x), y: Math.round(y) }; }
  function tileToPixel(col, row){ return { x: o.x + (col - row) * hw, y: o.y + (col + row + 1) * hh }; }
  function emit(id, event, payload){ for (const key of [id, '*']) for (const fn of (listeners.get(key + ':' + event) || [])) fn(motors.get(id), payload); }
  function place(id, p){ const entry = (window.__SCENE_ELEMENTS__ || new Map()).get(id); if (!entry) return; entry.el.style.left = (p.x - entry.item.width / 2) + 'px'; entry.el.style.top = (p.y - entry.item.height) + 'px'; }
  const running = new Map();
  function spawnMotor(id, route){
    const m = motors.get(id); if (!m || m.category === 'asset') return;
    const entry = (window.__SCENE_ELEMENTS__ || new Map()).get(id); if (!entry) return;
    clearTimeout(running.get(id));
    const path = (route || m.route || []).map(p => tileToPixel(p.col, p.row));
    if (m.exit) path.push(m.exit);
    entry.el.style.transition = 'none'; place(id, m.spawn || m.axis); entry.el.classList.remove('is-hidden'); emit(id, 'spawn');
    const velocity = Math.max(.1, Number(m.script.config.speed) || 1) * 160; let i = 0, previous = m.spawn || m.axis;
    function step(){ if (i >= path.length) { emit(id, 'arrive'); if (m.exit) { entry.el.classList.add('is-hidden'); emit(id, 'despawn'); } running.delete(id); return; }
      const next = path[i++]; const duration = Math.max(16, Math.hypot(next.x - previous.x, next.y - previous.y) / velocity * 1000);
      entry.el.style.transition = 'left ' + duration + 'ms linear, top ' + duration + 'ms linear'; place(id, next); emit(id, 'walk', next); previous = next; running.set(id, setTimeout(step, duration));
    }
    running.set(id, setTimeout(step, 32));
  }
  window.SceneEngine = {
    manifest, pixelToTile, tileToPixel, spawnMotor, spawnLead: spawnMotor,
    list: category => manifest.motors.filter(m => !category || m.category === category),
    get: id => motors.get(id),
    on: (id, event, fn) => { const key = id + ':' + event; listeners.set(key, [...(listeners.get(key) || []), fn]); },
    call: (id, event, payload) => { if (event === 'spawn') return spawnMotor(id, payload); if (event === 'despawn') { clearTimeout(running.get(id)); const entry = (window.__SCENE_ELEMENTS__ || new Map()).get(id); if (entry) entry.el.classList.add('is-hidden'); } emit(id, event, payload); },
  };
  // Scripts ficam configurados mas nao sao chamados automaticamente.
})();