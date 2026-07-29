export type Rect = { x: number; y: number; width: number; height: number };
export type PetMode = 'roam' | 'climb' | 'perch' | 'hop' | 'rest';
export type PetState = {
  x: number; y: number; vx: number; vy: number; width: number; height: number;
  mode: PetMode; direction: 1 | -1; modeUntil: number; anchor?: Rect;
  /** Transient state for an animation mode.  It is deliberately screen-relative. */
  modeStartedAt?: number;
  lastSteppedAt?: number;
  climbDirection?: 1 | -1;
  anchorSide?: 1 | -1;
  homeY?: number;
};

declare global {
  interface Window {
    screenMonkey?: {
      setPointerInteractive(interactive: boolean): void;
      onWindowRects(listener: (rects: Rect[]) => void): () => void;
      onPaused(listener: (paused: boolean) => void): () => void;
    };
  }
}
