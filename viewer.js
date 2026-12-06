(function(){
  const data = window.__SCENE_DATA__ || { world: { width: 3200, height: 2400 }, layers: [] };
  const engine = window.__SCENE_ENGINE__;
  const stage = document.getElementById('stage');
  const world = document.getElementById('world');
  const label = document.getElementById('zoom-label');
  const fill = document.getElementById('preloader-fill');
  const text = document.getElementById('preloader-text');
  const SAFETY_DELAY = 2000; // tampao: espera 2s depois do checker antes de liberar
  world.style.width = data.world.width + 'px';
  world.style.height = data.world.height + 'px';

  function drawFloor(){
    const c = document.getElementById('floor'); c.width = data.world.width; c.height = data.world.height;
    const g = c.getContext('2d'); if (!g || !engine) return false;
    const t = engine.floor.tile, o = engine.floor.origin, hw = t.width / 2, hh = t.height / 2;
    g.fillStyle = '#1c1f1c'; g.fillRect(0, 0, c.width, c.height);
    g.strokeStyle = 'rgba(255,255,255,.08)'; g.lineWidth = 1;
    const n = Math.ceil((c.width / hw + c.height / hh)) + 2;
    for (let i = -n; i <= n; i++) {
      g.beginPath(); g.moveTo(o.x + i * hw, o.y + i * hh * -1 + 0); g.lineTo(o.x + i * hw + n * hw, o.y - i * hh + n * hh); g.stroke();
      g.beginPath(); g.moveTo(o.x + i * hw, o.y + i * hh); g.lineTo(o.x + i * hw - n * hw, o.y + i * hh + n * hh); g.stroke();
    }
    return true;
  }

  const elements = new Map();
  for (const item of data.layers) {
    const el = document.createElement('div');
    el.className = 'layer' + (engine?.motors.some(m => m.id === item.id && m.spawn) ? ' is-hidden' : '');
    el.dataset.motor = item.id; el.dataset.category = item.category;
    el.style.left = item.left + 'px'; el.style.top = item.top + 'px';
    el.style.width = item.width + 'px'; el.style.height = item.height + 'px';
    el.style.zIndex = String(item.zIndex);
    el.innerHTML = '<svg viewBox="' + item.viewBox + '"><image href="' + item.src + '" width="' + item.imgWidth + '" height="' + item.imgHeight + '"/></svg>';
    world.appendChild(el); elements.set(item.id, { el, item });
  }
  if (engine) for (const m of engine.motors) if (m.spawn) {
    const mk = document.createElement('div'); mk.className = 'spawn-marker'; mk.title = 'Spawn ' + m.id;
    mk.style.left = m.spawn.x + 'px'; mk.style.top = m.spawn.y + 'px'; world.appendChild(mk);
  }
  window.__SCENE_ELEMENTS__ = elements;

  let x = 0, y = 0, k = 1, dragging = false, lx = 0, ly = 0;
  function render(){ world.style.transform = 'translate(' + x + 'px,' + y + 'px) scale(' + k + ')'; label.textContent = Math.round(k * 100) + '%'; }
  window.__SCENE_CAMERA__ = { get: () => ({ x, y, k }), set: (nx, ny, nk) => { x = nx; y = ny; k = nk; render(); } };
  function fit(){
    const w = stage.clientWidth || 1000, h = stage.clientHeight || 700;
    if (!data.layers.length) { k = Math.min(w / data.world.width, h / data.world.height); x = (w - data.world.width * k) / 2; y = (h - data.world.height * k) / 2; render(); return; }
    const left = Math.min(...data.layers.map(l => l.left)), top = Math.min(...data.layers.map(l => l.top));
    const right = Math.max(...data.layers.map(l => l.left + l.width)), bottom = Math.max(...data.layers.map(l => l.top + l.height));
    k = Math.max(0.05, Math.min(8, Math.min(w / Math.max(1, right - left), h / Math.max(1, bottom - top)) * 0.8));
    x = w / 2 - ((left + right) / 2) * k; y = h / 2 - ((top + bottom) / 2) * k; render();
  }
  stage.addEventListener('pointerdown', e => { dragging = true; lx = e.clientX; ly = e.clientY; });
  window.addEventListener('pointermove', e => { if (!dragging) return; x += e.clientX - lx; y += e.clientY - ly; lx = e.clientX; ly = e.clientY; render(); });
  window.addEventListener('pointerup', () => { dragging = false; });
  stage.addEventListener('wheel', e => { e.preventDefault(); const factor = e.deltaY < 0 ? 1.15 : 1 / 1.15; const nk = Math.max(0.05, Math.min(16, k * factor)); const rect = stage.getBoundingClientRect(); const cx = e.clientX - rect.left, cy = e.clientY - rect.top; x = cx - (cx - x) * (nk / k); y = cy - (cy - y) * (nk / k); k = nk; render(); }, { passive: false });
  document.getElementById('zoom-in').addEventListener('click', () => { k = Math.min(16, k * 1.2); render(); });
  document.getElementById('zoom-out').addEventListener('click', () => { k = Math.max(0.05, k / 1.2); render(); });
  document.getElementById('zoom-reset').addEventListener('click', fit);
  window.addEventListener('resize', fit);

  // Preloader + checker
  const sources = Array.from(new Set(data.layers.map(l => l.src)));
  let done = 0; const failed = [];
  function progress(){ const pct = sources.length ? Math.round(done / sources.length * 100) : 100; fill.style.width = pct + '%'; text.textContent = 'Carregando ' + pct + '%'; }
  progress();
  Promise.all(sources.map(src => new Promise(resolve => {
    const img = new Image();
    img.onload = () => (img.decode ? img.decode().catch(() => {}) : Promise.resolve()).then(() => { done++; progress(); resolve(true); });
    img.onerror = () => { failed.push(src); done++; progress(); resolve(false); };
    img.src = src;
  }))).then(() => {
    const floorOk = drawFloor();
    const allOk = failed.length === 0 && floorOk && elements.size === data.layers.length;
    if (!allOk) { text.textContent = 'Falha ao carregar: ' + (failed.join(', ') || 'chão do mapa'); return; }
    text.textContent = 'Tudo pronto. Iniciando...';
    fit();
    setTimeout(() => {
      document.body.classList.remove('is-loading');
      document.getElementById('preloader').classList.add('is-done');
      window.dispatchEvent(new CustomEvent('scene:ready', { detail: engine }));
    }, SAFETY_DELAY);
  });
})();