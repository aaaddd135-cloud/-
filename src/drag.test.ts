import { describe, expect, it } from 'vitest';
import { clampDraggedPosition, passedDragThreshold } from './drag';

describe('pet dragging', () => {
  it('preserves the grab offset while moving inside the desktop', () => {
    expect(clampDraggedPosition({
      pointerX: 420, pointerY: 310, offsetX: 40, offsetY: 55,
      petWidth: 128, petHeight: 128, viewportWidth: 1200, viewportHeight: 800,
    })).toEqual({ x: 380, y: 255 });
  });

  it('keeps the dragged pet fully inside every desktop edge', () => {
    const common = { offsetX: 64, offsetY: 64, petWidth: 128, petHeight: 128, viewportWidth: 800, viewportHeight: 600 };
    expect(clampDraggedPosition({ ...common, pointerX: -20, pointerY: -10 })).toEqual({ x: 0, y: 0 });
    expect(clampDraggedPosition({ ...common, pointerX: 900, pointerY: 700 })).toEqual({ x: 672, y: 472 });
  });

  it('distinguishes a drag from a normal left click', () => {
    expect(passedDragThreshold(100, 100, 103, 103)).toBe(false);
    expect(passedDragThreshold(100, 100, 106, 100)).toBe(true);
  });
});
