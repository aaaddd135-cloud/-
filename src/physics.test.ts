import { describe, expect, it } from 'vitest';
import { overlaps, pickMode, resolveObstacle, resolveWorldBounds, stepPet } from './physics';
import type { PetState, Rect } from './types';

const world: Rect = { x: 0, y: 0, width: 800, height: 600 };
const pet: PetState = { x: 100, y: 100, vx: 2, vy: 0, width: 40, height: 40, direction: 1, mode: 'roam', modeUntil: Infinity };

describe('pet physics', () => {
  it('detects solid rectangle overlaps', () => expect(overlaps({ x: 0, y: 0, width: 10, height: 10 }, { x: 9, y: 1, width: 10, height: 10 })).toBe(true));
  it('keeps the pet inside virtual desktop bounds', () => {
    const next = resolveWorldBounds({ ...pet, x: 790, y: -5, vx: 5 }, world);
    expect(next.x).toBe(760); expect(next.y).toBe(0); expect(next.direction).toBe(-1);
  });
  it('pushes a pet out of a window obstacle', () => {
    const next = resolveObstacle({ ...pet, x: 180, y: 120 }, { x: 200, y: 100, width: 300, height: 300 });
    expect(overlaps({ x: next.x, y: next.y, width: next.width, height: next.height }, { x: 200, y: 100, width: 300, height: 300 })).toBe(false);
  });
  it('can transition into autonomous climb/perch modes when windows exist', () => {
    expect(pickMode(0, pet, [{ x: 1, y: 1, width: 10, height: 10 }], () => 0.2)).toBe('climb');
    const perchRandom = [0.3, 0.8];
    expect(pickMode(0, pet, [{ x: 1, y: 1, width: 10, height: 10 }], () => perchRandom.shift()!)).toBe('perch');
  });
  it('uses calmer movement when reduced motion is enabled', () => {
    const normal = stepPet({ ...pet, modeUntil: Infinity }, world, [], 1, false, () => 0.8);
    const calm = stepPet({ ...pet, modeUntil: Infinity }, world, [], 1, true, () => 0.8);
    expect(Math.abs(calm.x - pet.x)).toBeLessThan(Math.abs(normal.x - pet.x));
  });
  it('explores the desktop vertically while roaming', () => {
    const next = stepPet({ ...pet, climbDirection: 1, lastSteppedAt: 0, modeUntil: Infinity }, world, [], 100, false, () => 0.8);
    expect(next.y).toBeGreaterThan(pet.y);
    expect(next.x).toBeGreaterThan(pet.x);
  });
  it('climbs both upward and downward along a window side without entering it', () => {
    const obstacle = { x: 300, y: 100, width: 240, height: 360 };
    const rising = stepPet({ ...pet, x: 260, y: 250, mode: 'climb', anchor: obstacle, anchorSide: -1, climbDirection: -1, modeStartedAt: 0, lastSteppedAt: 0, modeUntil: Infinity }, world, [obstacle], 100, false);
    const falling = stepPet({ ...pet, x: 260, y: 250, mode: 'climb', anchor: obstacle, anchorSide: -1, climbDirection: 1, modeStartedAt: 0, lastSteppedAt: 0, modeUntil: Infinity }, world, [obstacle], 100, false);
    expect(rising.y).toBeLessThan(250);
    expect(falling.y).toBeGreaterThan(250);
    expect(rising.x + rising.width).toBe(obstacle.x);
    expect(falling.x + falling.width).toBe(obstacle.x);
  });
  it('perches on a top edge and turns around at its ends', () => {
    const obstacle = { x: 200, y: 250, width: 120, height: 180 };
    const next = stepPet({ ...pet, x: 278, y: 0, direction: 1, mode: 'perch', anchor: obstacle, modeStartedAt: 0, lastSteppedAt: 0, modeUntil: Infinity }, world, [obstacle], 100, false);
    expect(next.y + next.height).toBe(obstacle.y);
    expect(next.x).toBe(obstacle.x + obstacle.width - next.width);
    expect(next.direction).toBe(-1);
    expect(overlaps({ x: next.x, y: next.y, width: next.width, height: next.height }, obstacle)).toBe(false);
  });
  it('does not leave the pet embedded after resolving overlapping window rectangles', () => {
    const windows = [{ x: 200, y: 100, width: 220, height: 280 }, { x: 380, y: 100, width: 220, height: 280 }];
    const next = stepPet({ ...pet, x: 390, y: 180, mode: 'roam', modeStartedAt: 0, lastSteppedAt: 0, modeUntil: Infinity }, world, windows, 100, false);
    expect(windows.some(obstacle => overlaps({ x: next.x, y: next.y, width: next.width, height: next.height }, obstacle))).toBe(false);
  });
});
