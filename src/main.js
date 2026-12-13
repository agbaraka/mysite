const MOBILE_BREAKPOINT = 768;
const REPULSE_DISTANCE = 140;
const PUSH_COUNT = 4;

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

function getLayoutConfig(width, height) {
  const isSmallScreen = width < MOBILE_BREAKPOINT;
  const area = width * height;
  if (isSmallScreen) {
    return {
      count: clamp(Math.round(area / 10000), 10, 24),
      linkDistance: 110,
      maxExtra: 8,
    };
  }
  return {
    count: clamp(Math.round(area / 8000), 20, 60),
    linkDistance: 150,
    maxExtra: 16,
  };
}

function createParticle(width, height, x, y) {
  const angle = Math.random() * Math.PI * 2;
  const speed = 25 + Math.random() * 50;
  return {
    x: x ?? Math.random() * width,
    y: y ?? Math.random() * height,
    vx: Math.cos(angle) * speed,
    vy: Math.sin(angle) * speed,
    r: 1 + Math.random() * 4,
  };
}

function startParticles(container) {
  const canvas = document.createElement('canvas');
  canvas.style.display = 'block';
  canvas.style.width = '100%';
  canvas.style.height = '100%';
  container.appendChild(canvas);

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    canvas.remove();
    return () => {};
  }

  let width = 0;
  let height = 0;
  let baseCount = 0;
  let linkDistance = 150;
  let maxExtra = 16;
  let particles = [];
  let pointer = null;
  let rafId = 0;
  let lastTime = 0;
  let inView = true;
  let destroyed = false;

  const isCoarsePointer = () => Boolean(window.matchMedia?.('(pointer: coarse)')?.matches);

  function resize() {
    width = container.clientWidth || container.offsetWidth || 0;
    height = container.clientHeight || container.offsetHeight || 0;
    if (width <= 0 || height <= 0) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    if (typeof ctx.setTransform === 'function') {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    const config = getLayoutConfig(width, height);
    baseCount = config.count;
    linkDistance = config.linkDistance;
    maxExtra = config.maxExtra;

    for (const p of particles) {
      p.x = clamp(p.x, 0, width);
      p.y = clamp(p.y, 0, height);
    }
    while (particles.length < baseCount) {
      particles.push(createParticle(width, height));
    }
    if (particles.length > baseCount) {
      particles.length = baseCount;
    }
  }

  function step(now) {
    rafId = 0;
    if (destroyed || !inView || document.hidden) return;

    const dt = lastTime ? Math.min((now - lastTime) / 1000, 0.05) : 1 / 60;
    lastTime = now;

    ctx.clearRect(0, 0, width, height);

    const linkDistSq = linkDistance * linkDistance;
    const repulseDistSq = REPULSE_DISTANCE * REPULSE_DISTANCE;

    for (const p of particles) {
      p.x += p.vx * dt;
      p.y += p.vy * dt;

      if (pointer) {
        const dx = p.x - pointer.x;
        const dy = p.y - pointer.y;
        const distSq = dx * dx + dy * dy;
        if (distSq > 0 && distSq < repulseDistSq) {
          const dist = Math.sqrt(distSq);
          const push = ((REPULSE_DISTANCE - dist) / REPULSE_DISTANCE) * 180 * dt;
          p.x += (dx / dist) * push;
          p.y += (dy / dist) * push;
        }
      }

      if (p.x < -p.r) p.x = width + p.r;
      else if (p.x > width + p.r) p.x = -p.r;

      if (p.y < -p.r) p.y = height + p.r;
      else if (p.y > height + p.r) p.y = -p.r;
    }

    ctx.lineWidth = 1;
    for (let i = 0; i < particles.length; i++) {
      const a = particles[i];
      for (let j = i + 1; j < particles.length; j++) {
        const b = particles[j];
        const dx = a.x - b.x;
        const dy = a.y - b.y;
        const distSq = dx * dx + dy * dy;
        if (distSq < linkDistSq) {
          const alpha = (1 - Math.sqrt(distSq) / linkDistance) * 0.7;
          ctx.strokeStyle = `rgba(255, 255, 255, ${alpha.toFixed(3)})`;
          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);
          ctx.stroke();
        }
      }
    }

    ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
    for (const p of particles) {
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
    }

    rafId = window.requestAnimationFrame(step);
  }

  function schedule() {
    if (!destroyed && inView && !document.hidden && !rafId) {
      lastTime = 0;
      rafId = window.requestAnimationFrame(step);
    }
  }

  function stopLoop() {
    if (rafId) {
      window.cancelAnimationFrame(rafId);
      rafId = 0;
    }
  }

  const interactionTarget = container.parentElement || container;

  function onMouseMove(event) {
    if (isCoarsePointer() || typeof canvas.getBoundingClientRect !== 'function') return;
    const rect = canvas.getBoundingClientRect();
    pointer = { x: event.clientX - rect.left, y: event.clientY - rect.top };
  }

  function onMouseLeave() {
    pointer = null;
  }

  function onClick(event) {
    if (event.target?.closest?.('a, button') || typeof canvas.getBoundingClientRect !== 'function') {
      return;
    }
    const rect = canvas.getBoundingClientRect();
    const x = event.clientX - rect.left;
    const y = event.clientY - rect.top;
    const limit = baseCount + maxExtra;
    for (let i = 0; i < PUSH_COUNT && particles.length < limit; i++) {
      particles.push(createParticle(width, height, x, y));
    }
  }

  function onVisibilityChange() {
    if (document.hidden) stopLoop();
    else schedule();
  }

  let resizeObserver;
  if (typeof window.ResizeObserver === 'function') {
    resizeObserver = new window.ResizeObserver(resize);
    resizeObserver.observe(container);
  } else {
    window.addEventListener('resize', resize);
  }

  let intersectionObserver;
  if (typeof window.IntersectionObserver === 'function') {
    intersectionObserver = new window.IntersectionObserver((entries) => {
      inView = entries.some((entry) => entry.isIntersecting);
      if (inView) schedule();
      else stopLoop();
    });
    intersectionObserver.observe(container);
  }

  interactionTarget.addEventListener?.('mousemove', onMouseMove);
  interactionTarget.addEventListener?.('mouseleave', onMouseLeave);
  interactionTarget.addEventListener?.('click', onClick);
  document.addEventListener?.('visibilitychange', onVisibilityChange);

  resize();
  schedule();

  return function destroy() {
    destroyed = true;
    stopLoop();
    resizeObserver?.disconnect();
    if (!resizeObserver) window.removeEventListener?.('resize', resize);
    intersectionObserver?.disconnect();
    interactionTarget.removeEventListener?.('mousemove', onMouseMove);
    interactionTarget.removeEventListener?.('mouseleave', onMouseLeave);
    interactionTarget.removeEventListener?.('click', onClick);
    document.removeEventListener?.('visibilitychange', onVisibilityChange);
    canvas.remove();
  };
}

function initHeroParticles() {
  const container = document.getElementById('hero-particles');
  if (!container) return;

  const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)');
  let destroy = null;

  const sync = (shouldReduce) => {
    if (shouldReduce) {
      destroy?.();
      destroy = null;
    } else if (!destroy) {
      destroy = startParticles(container);
    }
  };

  sync(Boolean(reducedMotion?.matches));
  reducedMotion?.addEventListener?.('change', (event) => sync(event.matches));
}

initHeroParticles();
