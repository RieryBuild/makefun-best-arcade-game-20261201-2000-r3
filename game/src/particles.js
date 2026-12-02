// Particles: sparks, steam, embers, and the hammer burst. Pure data + a
// step function; the renderer draws them. Nothing here allocates after
// createParticles returns (a fixed pool, like the world's item pool).
export function createParticles(capacity) {
  const pool = [];
  for (let i = 0; i < capacity; i += 1) {
    pool.push({ active: false, x: 0, y: 0, vx: 0, vy: 0, life: 0, maxLife: 1, size: 2, color: '#ffb347', gravity: 0, kind: 'spark' });
  }

  function spawn(x, y, vx, vy, life, size, color, gravity, kind) {
    for (const p of pool) {
      if (p.active) continue;
      p.active = true;
      p.x = x; p.y = y; p.vx = vx; p.vy = vy;
      p.life = life; p.maxLife = life; p.size = size;
      p.color = color; p.gravity = gravity || 0; p.kind = kind || 'spark';
      return;
    }
  }

  function burst(x, y, n, color, speed, life, size, gravity) {
    for (let i = 0; i < n; i += 1) {
      const a = Math.random() * Math.PI * 2;
      const s = speed * (0.3 + Math.random() * 0.7);
      spawn(x, y, Math.cos(a) * s, Math.sin(a) * s - speed * 0.3, life * (0.6 + Math.random() * 0.6), size * (0.6 + Math.random() * 0.8), color, gravity, 'spark');
    }
  }

  function steam(x, y, n) {
    for (let i = 0; i < n; i += 1) {
      spawn(x + (Math.random() - 0.5) * 40, y, (Math.random() - 0.5) * 20, -40 - Math.random() * 60, 0.9 + Math.random() * 0.6, 5 + Math.random() * 7, '#cfd8dc', -30, 'steam');
    }
  }

  function embers(x, y, n) {
    for (let i = 0; i < n; i += 1) {
      spawn(x + (Math.random() - 0.5) * 200, y, (Math.random() - 0.5) * 15, -20 - Math.random() * 40, 1.5 + Math.random() * 1.5, 1.5 + Math.random() * 2, '#ff9d00', -12, 'ember');
    }
  }

  function step(dt) {
    for (const p of pool) {
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) { p.active = false; continue; }
      p.vy += p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }
  }

  function clear() {
    for (const p of pool) p.active = false;
  }

  return { pool, spawn, burst, steam, embers, step, clear };
}
