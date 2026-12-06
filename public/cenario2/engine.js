(function(){
  const manifest = window.__SCENE_ENGINE__ || { motors: [], floor: { tile: { width: 160, height: 80 }, origin: { x: 0, y: 0 } } };
  const t = manifest.floor.tile, o = manifest.floor.origin, hw = t.width / 2, hh = t.height / 2;
  const motors = new Map((manifest.motors || []).map(m => [m.id, m]));
  const listeners = new Map();
  const FLOOR_H = 448;
  let activeFloor = 0;
  let floorTransparent = true; // andares inferiores transparentes quando lead sobe
  const obstacles = []; // {x,y,w,h,floor} preenchido pelo viewer a partir de assets

  function pixelToTile(x, y){ const dx = (x - o.x) / hw, dy = (y - o.y) / hh; return { col: Math.floor((dy + dx) / 2), row: Math.floor((dy - dx) / 2), x: Math.round(x), y: Math.round(y) }; }
  function tileToPixel(col, row){ return { x: o.x + (col - row) * hw, y: o.y + (col + row + 1) * hh }; }
  function emit(id, event, payload){ for (const key of [id, '*']) for (const fn of (listeners.get(key + ':' + event) || [])) fn(motors.get(id), payload); }
  function place(id, p, floor){
    const entry = (window.__SCENE_ELEMENTS__ || new Map()).get(id); if (!entry) return;
    const elev = (floor != null ? floor : (entry.floor || 0)) * FLOOR_H;
    entry.el.style.left = (p.x - entry.item.width / 2) + 'px';
    entry.el.style.top = (p.y - entry.item.height - elev) + 'px';
    // depth: y maior = na frente (evita sobrepor objetos atrás)
    entry.el.style.zIndex = String(Math.round(p.y) + (floor || 0) * 10000);
  }
  function hitsObstacle(x, y, floor){
    for (const ob of obstacles) {
      if ((ob.floor || 0) !== (floor || 0)) continue;
      if (x >= ob.x && x <= ob.x + ob.w && y >= ob.y && y <= ob.y + ob.h) return true;
    }
    return false;
  }
  /** Caminho simples com desvio: se segmento bate obstáculo, tenta offset lateral. */
  function smartPath(from, to, floor){
    const path = [];
    const steps = 8;
    let cur = { x: from.x, y: from.y };
    for (let s = 1; s <= steps; s++) {
      let nx = from.x + (to.x - from.x) * (s / steps);
      let ny = from.y + (to.y - from.y) * (s / steps);
      if (hitsObstacle(nx, ny, floor)) {
        // desvio perpendicular
        const dx = to.x - from.x, dy = to.y - from.y, len = Math.hypot(dx, dy) || 1;
        const ox = -dy / len * 60, oy = dx / len * 60;
        const a = { x: nx + ox, y: ny + oy }, b = { x: nx - ox, y: ny - oy };
        if (!hitsObstacle(a.x, a.y, floor)) { nx = a.x; ny = a.y; }
        else if (!hitsObstacle(b.x, b.y, floor)) { nx = b.x; ny = b.y; }
      }
      path.push({ x: Math.round(nx), y: Math.round(ny) });
      cur = { x: nx, y: ny };
    }
    path.push({ x: to.x, y: to.y });
    return path;
  }

  const running = new Map();
  const state = new Map(); // id -> { floor, sitting }

  function spawnMotor(id, route){
    const m = motors.get(id); if (!m || m.category === 'asset') return;
    const entry = (window.__SCENE_ELEMENTS__ || new Map()).get(id); if (!entry) return;
    clearTimeout(running.get(id));
    let path;
    if (route && route.length && typeof route[0] === 'object' && 'x' in route[0]) {
      path = route;
    } else {
      const pts = (route || m.route || []).map(p => p.col != null ? tileToPixel(p.col, p.row) : p);
      if (m.exit) pts.push(m.exit);
      // smart path entre pontos consecutivos
      path = [];
      let prev = m.spawn || m.axis;
      for (const p of pts) {
        path.push(...smartPath(prev, p, state.get(id)?.floor || 0));
        prev = p;
      }
    }
    const fl = state.get(id)?.floor || 0;
    entry.el.style.transition = 'none'; place(id, m.spawn || m.axis, fl); entry.el.classList.remove('is-hidden');
    state.set(id, { floor: fl, sitting: false });
    emit(id, 'spawn');
    const velocity = Math.max(.1, Number(m.script?.config?.speed) || 1) * 160;
    let i = 0, previous = m.spawn || m.axis;
    function step(){
      if (i >= path.length) {
        emit(id, 'arrive');
        if (m.exit) { entry.el.classList.add('is-hidden'); emit(id, 'despawn'); }
        running.delete(id); return;
      }
      const next = path[i++];
      const duration = Math.max(16, Math.hypot(next.x - previous.x, next.y - previous.y) / velocity * 1000);
      entry.el.style.transition = 'left ' + duration + 'ms linear, top ' + duration + 'ms linear';
      place(id, next, state.get(id)?.floor || 0);
      emit(id, 'walk', next);
      previous = next;
      running.set(id, setTimeout(step, duration));
    }
    running.set(id, setTimeout(step, 32));
  }

  function walkTo(id, target, opts){
    const m = motors.get(id); if (!m) return;
    const entry = (window.__SCENE_ELEMENTS__ || new Map()).get(id); if (!entry) return;
    const st = state.get(id) || { floor: 0, sitting: false };
    const from = { x: parseFloat(entry.el.style.left) + entry.item.width / 2, y: parseFloat(entry.el.style.top) + entry.item.height + (st.floor || 0) * FLOOR_H };
    const path = smartPath(from, target, st.floor);
    clearTimeout(running.get(id));
    const velocity = (opts?.speed || 380);
    let i = 0, previous = from;
    function step(){
      if (i >= path.length) { emit(id, 'arrive', target); running.delete(id); if (opts?.onArrive) opts.onArrive(); return; }
      const next = path[i++];
      const duration = Math.max(16, Math.hypot(next.x - previous.x, next.y - previous.y) / velocity * 1000);
      entry.el.style.transition = 'left ' + duration + 'ms linear, top ' + duration + 'ms linear';
      place(id, next, st.floor);
      previous = next;
      running.set(id, setTimeout(step, duration));
    }
    running.set(id, setTimeout(step, 16));
  }

  function setFloor(id, floor){
    const st = state.get(id) || { floor: 0, sitting: false };
    st.floor = floor;
    state.set(id, st);
    activeFloor = Math.max(activeFloor, floor);
    applyFloorOpacity();
    emit(id, 'floor', { floor });
  }

  function sit(id, on){
    const st = state.get(id) || { floor: 0, sitting: false };
    st.sitting = !!on;
    state.set(id, st);
    const entry = (window.__SCENE_ELEMENTS__ || new Map()).get(id);
    if (entry) entry.el.classList.toggle('is-sitting', !!on);
    emit(id, on ? 'sit' : 'stand');
  }

  function applyFloorOpacity(){
    const els = window.__SCENE_ELEMENTS__;
    if (!els) return;
    for (const [id, entry] of els) {
      const fl = entry.floor ?? entry.item?.floor ?? 0;
      if (floorTransparent && fl < activeFloor) {
        entry.el.style.opacity = '0.35';
      } else {
        entry.el.style.opacity = '1';
      }
    }
  }

  function setFloorTransparent(on){
    floorTransparent = !!on;
    applyFloorOpacity();
  }

  function registerObstacle(ob){ obstacles.push(ob); }

  window.SceneEngine = {
    manifest, pixelToTile, tileToPixel, spawnMotor, spawnLead: spawnMotor, walkTo, sit, setFloor,
    setFloorTransparent, isFloorTransparent: () => floorTransparent, activeFloor: () => activeFloor,
    registerObstacle, applyFloorOpacity,
    list: category => (manifest.motors || []).filter(m => !category || m.category === category),
    get: id => motors.get(id),
    on: (id, event, fn) => { const key = id + ':' + event; listeners.set(key, [...(listeners.get(key) || []), fn]); },
    call: (id, event, payload) => {
      if (event === 'spawn') return spawnMotor(id, payload);
      if (event === 'despawn') {
        clearTimeout(running.get(id));
        const entry = (window.__SCENE_ELEMENTS__ || new Map()).get(id);
        if (entry) entry.el.classList.add('is-hidden');
      }
      if (event === 'sit') return sit(id, true);
      if (event === 'stand') return sit(id, false);
      emit(id, event, payload);
    },
  };
})();
