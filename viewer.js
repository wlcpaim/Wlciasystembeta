(function(){
  const data = window.__SCENE_DATA__ || { world: { width: 3200, height: 2400 }, layers: [] };
  const engine = window.__SCENE_ENGINE__;
  const stage = document.getElementById('stage');
  const world = document.getElementById('world');
  const label = document.getElementById('zoom-label');
  const fill = document.getElementById('preloader-fill');
  const text = document.getElementById('preloader-text');
  // Landing: sem arrasto/zoom do usuario (pagina fixa 9:16). Para analisar o cenario abra com ?edit=1.
  const EDIT = new URLSearchParams(location.search).has('edit');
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
  const imgCache = new Map();
  const DPR = Math.min(window.devicePixelRatio || 1, 2);
  // Desempenho: pecas estaticas (role "asset") sao desenhadas em canvas na tela (so o que esta visivel),
  // em blocos contiguos de zIndex. Personagens/motores continuam em DOM e se intercalam pelo zIndex.
  function domLayer(item){
    const el = document.createElement('div');
    el.className = 'layer' + (engine?.motors.some(m => m.id === item.id && m.spawn) ? ' is-hidden' : '');
    el.dataset.motor = item.id; el.dataset.category = item.category;
    el.style.left = item.left + 'px'; el.style.top = item.top + 'px';
    el.style.width = item.width + 'px'; el.style.height = item.height + 'px';
    el.style.zIndex = String(item.zIndex);
    el.innerHTML = '<svg viewBox="' + item.viewBox + '"><image href="' + item.src + '" width="' + item.imgWidth + '" height="' + item.imgHeight + '"/></svg>';
    world.appendChild(el); elements.set(item.id, { el, item });
  }
  const chunks = []; let chunk = null; let canvasOk = true;
  for (const item of data.layers) {
    if (item.category === 'asset' && canvasOk) {
      if (!chunk) {
        const c = document.createElement('canvas'); c.className = 'bake'; c.style.zIndex = String(item.zIndex);
        if (!c.getContext('2d')) { canvasOk = false; domLayer(item); continue; }
        world.appendChild(c); chunk = { canvas: c, ctx: c.getContext('2d'), items: [] }; chunks.push(chunk);
      }
      const v = item.viewBox.split(' ').map(Number);
      chunk.items.push({ item, src: item.src, bx: v[0], by: v[1], bw: v[2], bh: v[3] });
      elements.set(item.id, { el: document.createElement('div'), item });
    } else { chunk = null; domLayer(item); }
  }
  let dirty = false, bw0 = 0, bh0 = 0;
  function bake(){
    const W = stage.clientWidth || 1, H = stage.clientHeight || 1;
    const x0 = -x / k, y0 = -y / k, x1 = (W - x) / k, y1 = (H - y) / k;
    for (const ch of chunks) {
      const c = ch.canvas;
      if (W !== bw0 || H !== bh0) { c.width = Math.round(W * DPR); c.height = Math.round(H * DPR); c.style.width = W + 'px'; c.style.height = H + 'px'; }
      c.style.transform = 'translate(' + x0 + 'px,' + y0 + 'px) scale(' + (1 / k) + ')';
      const g = ch.ctx; g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, c.width, c.height);
      g.setTransform(DPR * k, 0, 0, DPR * k, DPR * x, DPR * y); g.imageSmoothingQuality = 'medium';
      for (const e of ch.items) {
        const it = e.item;
        if (it.left > x1 || it.top > y1 || it.left + it.width < x0 || it.top + it.height < y0) continue;
        const img = imgCache.get(e.src); if (!img || !img.complete || !img.naturalWidth) continue;
        g.drawImage(img, e.bx, e.by, e.bw, e.bh, it.left, it.top, it.width, it.height);
      }
    }
    bw0 = W; bh0 = H;
  }
  if (engine) for (const m of engine.motors) if (m.spawn) {
    const mk = document.createElement('div'); mk.className = 'spawn-marker'; mk.title = 'Spawn ' + m.id;
    mk.style.left = m.spawn.x + 'px'; mk.style.top = m.spawn.y + 'px'; world.appendChild(mk);
  }
  window.__SCENE_ELEMENTS__ = elements;

  let x = 0, y = 0, k = 1, dragging = false, lx = 0, ly = 0;
  function frame(){ dirty = false; world.style.transform = 'translate(' + x + 'px,' + y + 'px) scale(' + k + ')'; label.textContent = Math.round(k * 100) + '%'; bake(); }
  function render(){ if (dirty) return; dirty = true; requestAnimationFrame(frame); }
  window.__SCENE_CAMERA__ = { get: () => ({ x, y, k }), set: (nx, ny, nk) => { x = nx; y = ny; k = nk; render(); } };
  function fit(){
    const w = stage.clientWidth || 1000, h = stage.clientHeight || 700;
    if (!data.layers.length) { k = Math.min(w / data.world.width, h / data.world.height); x = (w - data.world.width * k) / 2; y = (h - data.world.height * k) / 2; render(); return; }
    const left = Math.min(...data.layers.map(l => l.left)), top = Math.min(...data.layers.map(l => l.top));
    const right = Math.max(...data.layers.map(l => l.left + l.width)), bottom = Math.max(...data.layers.map(l => l.top + l.height));
    k = Math.max(0.01, Math.min(8, Math.min(w / Math.max(1, right - left), h / Math.max(1, bottom - top)) * (EDIT ? 0.8 : 0.96)));
    x = w / 2 - ((left + right) / 2) * k; y = h / 2 - ((top + bottom) / 2) * k; render();
  }
  if (EDIT) stage.addEventListener('pointerdown', e => { dragging = true; lx = e.clientX; ly = e.clientY; });
  if (EDIT) window.addEventListener('pointermove', e => { if (!dragging) return; x += e.clientX - lx; y += e.clientY - ly; lx = e.clientX; ly = e.clientY; render(); });
  if (EDIT) window.addEventListener('pointerup', () => { dragging = false; });
  if (EDIT) stage.addEventListener('wheel', e => { e.preventDefault(); const factor = e.deltaY < 0 ? 1.15 : 1 / 1.15; const nk = Math.max(0.05, Math.min(16, k * factor)); const rect = stage.getBoundingClientRect(); const cx = e.clientX - rect.left, cy = e.clientY - rect.top; x = cx - (cx - x) * (nk / k); y = cy - (cy - y) * (nk / k); k = nk; render(); }, { passive: false });
  document.getElementById('zoom-in').addEventListener('click', () => { k = Math.min(16, k * 1.2); render(); });
  document.getElementById('zoom-out').addEventListener('click', () => { k = Math.max(0.05, k / 1.2); render(); });
  document.getElementById('zoom-reset').addEventListener('click', fit);
  window.addEventListener('resize', fit);


  // Registra obstáculos dos assets para path inteligente (não atravessar)
  if (window.SceneEngine && window.SceneEngine.registerObstacle) {
    for (const item of data.layers) {
      if (item.category === 'asset' || !item.category) {
        window.SceneEngine.registerObstacle({
          x: item.left, y: item.top + item.height * 0.55,
          w: item.width, h: item.height * 0.35,
          floor: item.floor || 0
        });
      }
    }
  }
  // Botão olho: ativa/desativa transparência de andares inferiores
  (function(){
    var btn = document.createElement('button');
    btn.id = 'floor-eye';
    btn.title = 'Transparência de andares';
    btn.textContent = '👁';
    btn.style.cssText = 'position:fixed;top:12px;right:12px;z-index:99998;width:44px;height:44px;border-radius:12px;border:none;background:rgba(10,12,10,.85);color:#fff;font-size:20px;cursor:pointer;box-shadow:0 4px 16px rgba(0,0,0,.35)';
    btn.onclick = function(){
      if (!window.SceneEngine) return;
      var on = !window.SceneEngine.isFloorTransparent();
      window.SceneEngine.setFloorTransparent(on);
      btn.style.opacity = on ? '1' : '0.5';
    };
    document.body.appendChild(btn);
  })();

  // Preloader + checker
  const sources = Array.from(new Set(data.layers.map(l => l.src)));
  let done = 0; const failed = [];
  function progress(){ const pct = sources.length ? Math.round(done / sources.length * 100) : 100; fill.style.width = pct + '%'; document.getElementById('preloader').style.setProperty('--p', pct); }
  progress();
  Promise.all(sources.map(src => new Promise(resolve => {
    const img = new Image(); imgCache.set(src, img);
    img.onload = () => (img.decode ? img.decode().catch(() => {}) : Promise.resolve()).then(() => { done++; progress(); resolve(true); });
    img.onerror = () => { failed.push(src); done++; progress(); resolve(false); };
    img.src = src;
  }))).then(() => {
    const floorOk = drawFloor();
    const allOk = failed.length === 0 && floorOk && elements.size === data.layers.length;
    if (!allOk) { text.textContent = 'Falha ao carregar: ' + (failed.join(', ') || 'chão do mapa'); return; }
    document.getElementById('preloader').style.setProperty('--p', 100);
    fit();
    setTimeout(() => {
      document.body.classList.remove('is-loading');
      window.dispatchEvent(new CustomEvent('scene:ready', { detail: engine }));
      // O preload só sai com o resultado REAL da checagem (bots, APIs, gateway); limite de 12 s.
      text.innerHTML = 'Checking<span class="pl-dots"><i>.</i><i>.</i><i>.</i></span>';
      const pl = document.getElementById('preloader');
      let over = false;
      const end = () => { if (over) return; over = true; pl.classList.add('is-done'); };
      window.addEventListener('scene:data', () => setTimeout(end, 350), { once: true });
      setTimeout(end, 12000);
      if (!(window.SceneConnector && window.SceneConnector.enabled)) setTimeout(end, 400);
    }, SAFETY_DELAY);
  });
})();