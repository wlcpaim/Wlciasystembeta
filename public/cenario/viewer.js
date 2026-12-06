/* Cenário Studio — visualizador independente, sem dependências. */
(function (global) {
  'use strict';
  function createViewer(container, data, options) {
    options = options || {};
    const base = options.assetBase || './';
    const ns = 'http://www.w3.org/2000/svg';
    const stage = document.createElement('div');
    stage.className = 'cs-stage';
    stage.setAttribute('aria-label', data.name);
    const world = document.createElement('div');
    world.className = 'cs-world';
    stage.appendChild(world);
    container.appendChild(stage);
    const camera = { x: 0, y: 0, k: 1 };
    const points = new Map();
    let previous = null;
    let destroyed = false;
    const assetPath = path => base.replace(/\/?$/, '/') + path;
    stage.style.backgroundImage = 'url(' + JSON.stringify(assetPath(data.floor.path)) + ')';
    world.style.width = data.world.width + 'px';
    world.style.height = data.world.height + 'px';
    data.layers.forEach(layer => {
      const svg = document.createElementNS(ns, 'svg');
      const b = layer.bbox;
      svg.setAttribute('viewBox', [b[0], b[1], b[2] - b[0], b[3] - b[1]].join(' '));
      svg.setAttribute('role', 'img');
      svg.setAttribute('aria-label', layer.name);
      svg.classList.add('cs-object');
      svg.dataset.layerId = layer.id;
      Object.assign(svg.style, { left: layer.worldX + 'px', top: layer.worldY + 'px', width: layer.displayWidth + 'px', height: layer.displayHeight + 'px', zIndex: String(layer.zIndex) });
      const image = document.createElementNS(ns, 'image');
      image.setAttribute('href', assetPath(layer.path));
      image.setAttribute('width', String(layer.originalWidth));
      image.setAttribute('height', String(layer.originalHeight));
      svg.appendChild(image);
      world.appendChild(svg);
    });
    function render() {
      world.style.transform = 'translate(' + camera.x + 'px,' + camera.y + 'px) scale(' + camera.k + ')';
      stage.style.backgroundSize = data.floor.width * camera.k + 'px ' + data.floor.height * camera.k + 'px';
      stage.style.backgroundPosition = camera.x + 'px ' + camera.y + 'px';
    }
    function fit() {
      if (destroyed || stage.clientWidth <= 0 || stage.clientHeight <= 0) return;
      const ls = data.layers;
      const left = ls.length ? Math.min(...ls.map(l => l.worldX)) : 0;
      const top = ls.length ? Math.min(...ls.map(l => l.worldY)) : 0;
      const right = ls.length ? Math.max(...ls.map(l => l.worldX + l.displayWidth)) : data.world.width;
      const bottom = ls.length ? Math.max(...ls.map(l => l.worldY + l.displayHeight)) : data.world.height;
      camera.k = Math.max(data.zoom.min, Math.min(data.zoom.max, stage.clientWidth / Math.max(1, right - left), stage.clientHeight / Math.max(1, bottom - top)) * (ls.length ? .8 : 1));
      camera.x = stage.clientWidth / 2 - (left + right) / 2 * camera.k;
      camera.y = stage.clientHeight / 2 - (top + bottom) / 2 * camera.k;
      render();
    }
    function zoomAt(x, y, factor) {
      const k = Math.max(data.zoom.min, Math.min(data.zoom.max, camera.k * factor));
      const ratio = k / camera.k;
      camera.x = x - (x - camera.x) * ratio;
      camera.y = y - (y - camera.y) * ratio;
      camera.k = k;
    }
    function gesture() {
      const p = Array.from(points.values());
      if (!p.length) return null;
      return p.length === 1 ? { x: p[0].x, y: p[0].y, distance: 0 } : { x: (p[0].x + p[1].x) / 2, y: (p[0].y + p[1].y) / 2, distance: Math.hypot(p[1].x - p[0].x, p[1].y - p[0].y) };
    }
    const controller = new AbortController();
    const signal = controller.signal;
    function local(e) { const r = stage.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }
    stage.addEventListener('pointerdown', e => {
      if (e.button !== 0) return;
      stage.setPointerCapture(e.pointerId);
      points.set(e.pointerId, local(e));
      previous = gesture();
    }, { signal });
    stage.addEventListener('pointermove', e => {
      if (!points.has(e.pointerId)) return;
      points.set(e.pointerId, local(e));
      const next = gesture();
      if (next && previous) {
        if (next.distance > 0 && previous.distance > 0) zoomAt(previous.x, previous.y, next.distance / previous.distance);
        camera.x += next.x - previous.x;
        camera.y += next.y - previous.y;
        render();
      }
      previous = next;
    }, { signal });
    const release = e => { points.delete(e.pointerId); previous = gesture(); };
    ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(type => stage.addEventListener(type, release, { signal }));
    stage.addEventListener('wheel', e => {
      e.preventDefault();
      const p = local(e);
      const delta = -e.deltaY * (e.deltaMode === 1 ? .05 : e.deltaMode ? 1 : .002) * (e.ctrlKey ? 10 : 1);
      zoomAt(p.x, p.y, Math.pow(2, delta));
      render();
    }, { passive: false, signal });
    const observer = new ResizeObserver(fit);
    observer.observe(stage);
    fit();
    return { fit, getCamera: () => ({ ...camera }), destroy: () => { destroyed = true; observer.disconnect(); controller.abort(); points.clear(); stage.remove(); } };
  }
  global.CenarioViewer = { create: createViewer };
  const container = document.getElementById('cenario');
  const source = document.getElementById('scene-data');
  if (container && source) createViewer(container, JSON.parse(source.textContent));
})(window);