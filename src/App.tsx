import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { clampDraggedPosition, passedDragThreshold } from './drag';
import { stepPet } from './physics';
import { QUOTE_DISMISS_MS, QUOTES } from './quotes';
import type { PetMode, PetState, Rect } from './types';

const PET_ID = 'glasses-crawler';
type Manifest = { id: string; frameWidth?: number; frameHeight?: number; states?: Record<string, string[]> };
type DragSession = {
  pointerId: number;
  offsetX: number;
  offsetY: number;
  startX: number;
  startY: number;
  lastX: number;
  moved: boolean;
};
const stateToAnimation: Record<PetMode, string> = { roam: 'walk', climb: 'climb', perch: 'perch', hop: 'hop', rest: 'rest' };
const baseUrl = import.meta.env.BASE_URL;

function useReducedMotion() {
  const media = useMemo(() => window.matchMedia('(prefers-reduced-motion: reduce)'), []);
  const [reduced, setReduced] = useState(media.matches);
  useEffect(() => { const listener = () => setReduced(media.matches); media.addEventListener('change', listener); return () => media.removeEventListener('change', listener); }, [media]);
  return reduced;
}
function frameUrl(frame: string) { return baseUrl + 'pets/' + PET_ID + '/' + frame; }

export function App() {
  const reducedMotion = useReducedMotion();
  const [manifest, setManifest] = useState<Manifest | null>(null);
  const [obstacles, setObstacles] = useState<Rect[]>([]);
  const [paused, setPaused] = useState(false);
  const [quote, setQuote] = useState<string | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [pet, setPet] = useState<PetState>(() => ({ x: Math.max(80, window.innerWidth * 0.35), y: Math.max(40, window.innerHeight * 0.32), vx: 0, vy: 0, width: 128, height: 128, direction: 1, mode: 'roam', modeUntil: 0 }));
  const frameIndex = useRef(0);
  const dragSession = useRef<DragSession | null>(null);
  const suppressClickUntil = useRef(0);
  const pointerInteractive = useRef(false);
  const updatePointerInteractive = useCallback((interactive: boolean) => {
    if (pointerInteractive.current === interactive) return;
    pointerInteractive.current = interactive;
    window.screenMonkey?.setPointerInteractive(interactive);
  }, []);
  const finishDragAt = useCallback((pointerId: number, clientX: number, clientY: number, captureTarget?: HTMLButtonElement) => {
    const session = dragSession.current;
    if (!session || session.pointerId !== pointerId) return;
    dragSession.current = null;
    if (captureTarget?.hasPointerCapture(pointerId)) captureTarget.releasePointerCapture(pointerId);
    setDragging(false);
    if (session.moved) suppressClickUntil.current = performance.now() + 300;
    const now = performance.now();
    setPet(previous => ({ ...previous, vx: 0, vy: 0, mode: 'roam', modeUntil: now + 1200, lastSteppedAt: now, anchor: undefined, homeY: previous.y }));
    window.requestAnimationFrame(() => {
      const target = document.elementFromPoint(clientX, clientY) as HTMLElement | null;
      updatePointerInteractive(Boolean(target?.closest('[data-pet-interactive]')));
    });
  }, [updatePointerInteractive]);

  useEffect(() => {
    fetch(baseUrl + 'pets/' + PET_ID + '/manifest.json').then(response => response.ok ? response.json() : null).then(setManifest).catch(() => setManifest(null));
    const stopWindows = window.screenMonkey?.onWindowRects(setObstacles);
    const stopPaused = window.screenMonkey?.onPaused(setPaused);
    return () => { stopWindows?.(); stopPaused?.(); };
  }, []);
  useEffect(() => {
    let animation = 0;
    const tick = (now: number) => {
      if (!paused && !dragSession.current) setPet(previous => stepPet(previous, { x: 0, y: 0, width: window.innerWidth, height: window.innerHeight }, obstacles, now, reducedMotion));
      animation = requestAnimationFrame(tick);
    };
    animation = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(animation);
  }, [obstacles, paused, reducedMotion]);
  useEffect(() => {
    const timer = window.setInterval(() => { frameIndex.current += 1; setPet(current => ({ ...current })); }, reducedMotion ? 600 : 145);
    return () => clearInterval(timer);
  }, [reducedMotion]);
  useEffect(() => {
    if (!quote) return;
    const timer = window.setTimeout(() => setQuote(null), QUOTE_DISMISS_MS);
    return () => clearTimeout(timer);
  }, [quote]);
  useEffect(() => {
    const finishFromMouse = (event: MouseEvent) => {
      const session = dragSession.current;
      if (session) finishDragAt(session.pointerId, event.clientX, event.clientY);
    };
    window.addEventListener('mouseup', finishFromMouse, true);
    return () => window.removeEventListener('mouseup', finishFromMouse, true);
  }, [finishDragAt]);
  useEffect(() => {
    const hitTest = (event: PointerEvent) => {
      const target = document.elementFromPoint(event.clientX, event.clientY) as HTMLElement | null;
      const interactive = Boolean(dragSession.current) || Boolean(target?.closest('[data-pet-interactive]'));
      if (!interactive) setMenuOpen(open => open ? false : open);
      updatePointerInteractive(interactive);
    };
    document.addEventListener('pointermove', hitTest, true);
    return () => { document.removeEventListener('pointermove', hitTest, true); updatePointerInteractive(false); };
  }, [updatePointerInteractive]);

  const animation = dragging ? 'walk' : quote || menuOpen ? 'speak' : stateToAnimation[pet.mode];
  const frames = manifest?.states?.[animation] ?? manifest?.states?.idle ?? [];
  const frame = frames.length ? frames[frameIndex.current % frames.length] : undefined;
  const left = Math.round(pet.x); const top = Math.round(pet.y);
  const transform = pet.mode === 'climb'
    ? `rotate(${(pet.climbDirection ?? 1) < 0 ? -90 : 90}deg)`
    : pet.direction < 0 ? 'scaleX(-1)' : undefined;
  const visualStyle = { left, top, width: manifest?.frameWidth ?? pet.width, height: manifest?.frameHeight ?? pet.height, transform };
  const bubbleStyle = { left: Math.max(8, Math.min(window.innerWidth - 268, left + 34)), top: Math.max(8, top - 66) };
  const menuStyle = { left: Math.max(8, Math.min(window.innerWidth - 338, left + 44)), top: Math.max(8, Math.min(window.innerHeight - 430, top + 44)) };
  const chooseQuote = (selected: string) => { setQuote(selected); setMenuOpen(false); };
  const startDrag = (event: React.PointerEvent<HTMLButtonElement>) => {
    if (event.button !== 0 || !event.isPrimary) return;
    event.preventDefault();
    const bounds = event.currentTarget.getBoundingClientRect();
    dragSession.current = {
      pointerId: event.pointerId,
      offsetX: event.clientX - bounds.left,
      offsetY: event.clientY - bounds.top,
      startX: event.clientX,
      startY: event.clientY,
      lastX: event.clientX,
      moved: false,
    };
    event.currentTarget.setPointerCapture(event.pointerId);
    updatePointerInteractive(true);
    setDragging(true);
    setMenuOpen(false);
    setQuote(null);
  };
  const moveDrag = (event: React.PointerEvent<HTMLButtonElement>) => {
    const session = dragSession.current;
    if (!session || session.pointerId !== event.pointerId) return;
    event.preventDefault();
    session.moved ||= passedDragThreshold(session.startX, session.startY, event.clientX, event.clientY);
    const deltaX = event.clientX - session.lastX;
    session.lastX = event.clientX;
    setPet(previous => {
      const position = clampDraggedPosition({
        pointerX: event.clientX,
        pointerY: event.clientY,
        offsetX: session.offsetX,
        offsetY: session.offsetY,
        petWidth: previous.width,
        petHeight: previous.height,
        viewportWidth: window.innerWidth,
        viewportHeight: window.innerHeight,
      });
      return {
        ...previous,
        ...position,
        vx: 0,
        vy: 0,
        direction: deltaX === 0 ? previous.direction : deltaX > 0 ? 1 : -1,
        mode: 'roam',
        modeUntil: Number.POSITIVE_INFINITY,
        anchor: undefined,
        homeY: position.y,
      };
    });
  };
  const finishDrag = (event: React.PointerEvent<HTMLButtonElement>) => {
    finishDragAt(event.pointerId, event.clientX, event.clientY, event.currentTarget);
  };

  return <main aria-label="星途桌宠透明桌面覆盖层">
    {quote && <div className="quote-bubble" data-pet-interactive style={bubbleStyle} onClick={() => setQuote(null)}>{quote}</div>}
    {menuOpen && <div className="quote-menu" data-pet-interactive role="menu" aria-label="选择台词" style={menuStyle}>
      {QUOTES.map(item => <button type="button" role="menuitem" key={item} onClick={() => chooseQuote(item)}>{item}</button>)}
    </div>}
    <button type="button" data-pet-interactive className={`pet${dragging ? ' is-dragging' : ''}`} aria-label="星途桌宠，左键拖动，右键选择语录"
      style={visualStyle}
      onPointerDown={startDrag}
      onPointerMove={moveDrag}
      onPointerUp={finishDrag}
      onPointerCancel={finishDrag}
      onLostPointerCapture={finishDrag}
      onContextMenu={event => { event.preventDefault(); if (!dragSession.current) { setMenuOpen(open => !open); setQuote(null); } }}
      onClick={() => { if (performance.now() < suppressClickUntil.current) return; setMenuOpen(false); if (quote) setQuote(null); }}>
      {frame ? <img src={frameUrl(frame)} alt="" draggable={false} /> : import.meta.env.DEV ? <span className="dev-fallback">◉</span> : null}
    </button>
  </main>;
}
