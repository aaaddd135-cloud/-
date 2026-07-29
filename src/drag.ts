export type DragPositionInput = {
  pointerX: number;
  pointerY: number;
  offsetX: number;
  offsetY: number;
  petWidth: number;
  petHeight: number;
  viewportWidth: number;
  viewportHeight: number;
};

const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), max);

export function clampDraggedPosition(input: DragPositionInput) {
  const maxX = Math.max(0, input.viewportWidth - input.petWidth);
  const maxY = Math.max(0, input.viewportHeight - input.petHeight);
  return {
    x: clamp(input.pointerX - input.offsetX, 0, maxX),
    y: clamp(input.pointerY - input.offsetY, 0, maxY),
  };
}

export function passedDragThreshold(startX: number, startY: number, currentX: number, currentY: number, threshold = 5) {
  return (currentX - startX) ** 2 + (currentY - startY) ** 2 >= threshold ** 2;
}
