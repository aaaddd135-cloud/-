import type { PetMode, PetState, Rect } from './types';

export const overlaps = (a: Rect, b: Rect) =>
  a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y;

const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), max);
const opposite = (direction: 1 | -1): 1 | -1 => direction === 1 ? -1 : 1;
const horizontalRange = (pet: PetState, obstacle: Rect) => ({
  min: obstacle.x,
  // A narrow window can still be perched on: keep the pet centred on its edge.
  max: Math.max(obstacle.x, obstacle.x + obstacle.width - pet.width),
});
const verticalRange = (pet: PetState, obstacle: Rect) => ({
  min: obstacle.y,
  max: Math.max(obstacle.y, obstacle.y + obstacle.height - pet.height),
});

export function resolveWorldBounds(pet: PetState, world: Rect): PetState {
  const next = { ...pet };
  const maxX = Math.max(world.x, world.x + world.width - next.width);
  const maxY = Math.max(world.y, world.y + world.height - next.height);
  if (next.x < world.x) { next.x = world.x; next.vx = Math.abs(next.vx); next.direction = 1; }
  if (next.x > maxX) { next.x = maxX; next.vx = -Math.abs(next.vx); next.direction = -1; }
  if (next.y < world.y) { next.y = world.y; next.vy = Math.abs(next.vy); next.climbDirection = 1; }
  if (next.y > maxY) { next.y = maxY; next.vy = -Math.abs(next.vy); next.climbDirection = -1; }
  return next;
}

/** Separate from the shallowest side. Callers may repeat this for overlapping windows. */
export function resolveObstacle(pet: PetState, obstacle: Rect): PetState {
  const body = { x: pet.x, y: pet.y, width: pet.width, height: pet.height };
  if (!overlaps(body, obstacle)) return pet;
  const next = { ...pet };
  const distances = [
    { amount: body.x + body.width - obstacle.x, side: 'left' },
    { amount: obstacle.x + obstacle.width - body.x, side: 'right' },
    { amount: body.y + body.height - obstacle.y, side: 'top' },
    { amount: obstacle.y + obstacle.height - body.y, side: 'bottom' },
  ] as const;
  const hit = distances.reduce((closest, candidate) => candidate.amount < closest.amount ? candidate : closest);
  if (hit.side === 'top') { next.y = obstacle.y - body.height; next.vy = 0; }
  else if (hit.side === 'bottom') { next.y = obstacle.y + obstacle.height; next.vy = 0; }
  else if (hit.side === 'left') { next.x = obstacle.x - body.width; next.vx = -Math.abs(next.vx || 1); next.direction = -1; }
  else { next.x = obstacle.x + obstacle.width; next.vx = Math.abs(next.vx || 1); next.direction = 1; }
  return next;
}

export function pickMode(_now: number, _pet: PetState, obstacles: Rect[], random: () => number): PetMode {
  if (obstacles.length && random() < 0.42) return random() < 0.55 ? 'climb' : 'perch';
  if (random() < 0.18) return 'rest';
  if (random() < 0.36) return 'hop';
  return 'roam';
}

function selectAnchor(pet: PetState, obstacles: Rect[], random: () => number) {
  const usable = obstacles.filter(obstacle => obstacle.width >= 24 && obstacle.height >= 24);
  if (!usable.length) return undefined;
  // Prefer a nearby edge; this avoids visibly teleporting across the desktop.
  const ranked = [...usable].sort((a, b) => {
    const ax = Math.max(a.x - (pet.x + pet.width), pet.x - (a.x + a.width), 0);
    const ay = Math.max(a.y - (pet.y + pet.height), pet.y - (a.y + a.height), 0);
    const bx = Math.max(b.x - (pet.x + pet.width), pet.x - (b.x + b.width), 0);
    const by = Math.max(b.y - (pet.y + pet.height), pet.y - (b.y + b.height), 0);
    return ax + ay - (bx + by);
  });
  return ranked[Math.min(ranked.length - 1, Math.floor(random() * Math.min(3, ranked.length)))];
}

function enterMode(next: PetState, now: number, world: Rect, obstacles: Rect[], reducedMotion: boolean, random: () => number) {
  next.mode = pickMode(now, next, obstacles, random);
  next.modeStartedAt = now;
  next.modeUntil = now + (reducedMotion ? 6000 : 2500 + random() * 5000);
  next.anchor = selectAnchor(next, obstacles, random);
  next.homeY = next.y;
  next.climbDirection = random() < 0.5 ? -1 : 1;
  next.anchorSide = random() < 0.5 ? -1 : 1;
  if ((next.mode === 'climb' || next.mode === 'perch') && !next.anchor) next.mode = 'roam';
  if (next.mode === 'climb' && next.anchor) {
    const range = verticalRange(next, next.anchor);
    next.y = clamp(next.y, range.min, range.max);
    next.x = next.anchorSide === -1 ? next.anchor.x - next.width : next.anchor.x + next.anchor.width;
  }
  if (next.mode === 'perch' && next.anchor) {
    const range = horizontalRange(next, next.anchor);
    next.y = next.anchor.y - next.height;
    next.x = clamp(next.x, range.min, range.max);
  }
  return resolveWorldBounds(next, world);
}

function escapeOverlappingWindows(pet: PetState, world: Rect, obstacles: Rect[]): PetState {
  if (!obstacles.some(obstacle => overlaps(pet, obstacle))) return pet;
  const candidates: PetState[] = [];
  for (const obstacle of obstacles) {
    candidates.push(
      { ...pet, x: obstacle.x - pet.width },
      { ...pet, x: obstacle.x + obstacle.width },
      { ...pet, y: obstacle.y - pet.height },
      { ...pet, y: obstacle.y + obstacle.height },
    );
  }
  const clear = candidates
    .map(candidate => resolveWorldBounds(candidate, world))
    .filter(candidate => !obstacles.some(obstacle => overlaps(candidate, obstacle)));
  if (clear.length) {
    return clear.reduce((nearest, candidate) => {
      const nearestDistance = (nearest.x - pet.x) ** 2 + (nearest.y - pet.y) ** 2;
      const candidateDistance = (candidate.x - pet.x) ** 2 + (candidate.y - pet.y) ** 2;
      return candidateDistance < nearestDistance ? candidate : nearest;
    });
  }
  // A full-screen obstacle cannot be escaped, but this remains a deterministic best effort.
  let next = pet;
  for (let pass = 0; pass < 3; pass += 1) for (const obstacle of obstacles) next = resolveObstacle(next, obstacle);
  return resolveWorldBounds(next, world);
}

export function stepPet(pet: PetState, world: Rect, obstacles: Rect[], now: number, reducedMotion: boolean, random = Math.random): PetState {
  let next = { ...pet };
  if (now >= next.modeUntil) next = enterMode(next, now, world, obstacles, reducedMotion, random);

  const elapsed = Math.max(8, Math.min(40, now - (next.lastSteppedAt ?? now - 16)));
  next.lastSteppedAt = now;
  const speed = reducedMotion ? 0.018 : 0.055; // CSS pixels per millisecond
  if (next.mode === 'rest') { next.vx = 0; next.vy = 0; return next; }

  if (next.mode === 'hop') {
    const duration = Math.max(1, next.modeUntil - (next.modeStartedAt ?? now));
    const phase = clamp((now - (next.modeStartedAt ?? now)) / duration, 0, 1);
    next.vx = next.direction * speed;
    next.vy = 0;
    next.x += next.vx * elapsed;
    next.y = (next.homeY ?? next.y) - Math.sin(Math.PI * phase) * (reducedMotion ? 8 : 28);
  } else if (next.mode === 'perch' && next.anchor) {
    const range = horizontalRange(next, next.anchor);
    next.vx = next.direction * speed;
    next.vy = 0;
    next.y = next.anchor.y - next.height;
    next.x += next.vx * elapsed;
    if (next.x <= range.min || next.x >= range.max) {
      next.x = clamp(next.x, range.min, range.max);
      next.direction = opposite(next.direction);
      next.vx = next.direction * speed;
    }
  } else if (next.mode === 'climb' && next.anchor) {
    const range = verticalRange(next, next.anchor);
    const vertical = next.climbDirection ?? 1;
    next.x = next.anchorSide === -1 ? next.anchor.x - next.width : next.anchor.x + next.anchor.width;
    next.vx = 0;
    next.vy = vertical * speed;
    next.y += next.vy * elapsed;
    if (next.y <= range.min || next.y >= range.max) {
      next.y = clamp(next.y, range.min, range.max);
      next.climbDirection = opposite(vertical);
      next.vy = next.climbDirection * speed;
    }
  } else {
    next.vx = next.direction * speed;
    // A gentle vertical drift lets the pet explore the full desktop instead of
    // tracing one horizontal line forever. Screen bounds reverse this heading.
    next.vy = (next.climbDirection ?? 1) * speed * 0.28;
    next.x += next.vx * elapsed;
    next.y += next.vy * elapsed;
  }

  next = resolveWorldBounds(next, world);
  return escapeOverlappingWindows(next, world, obstacles);
}
