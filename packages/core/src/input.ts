export interface InputTarget {
  /** Whether time runs across the screen (true) or down it. */
  isHorizontal(): boolean;
  panBy(pixels: number): void;
  zoomAt(factor: number, clientX: number, clientY: number): void;
  /** Called when a gesture starts, so that any movement in progress stops. */
  stop(): void;
  /** Called when a drag is let go, with its speed in pixels per millisecond. */
  release(velocity: number): void;
}

const DRAG_THRESHOLD = 5;
const LINE_HEIGHT = 16;

/** Connects mouse, pen, touch and wheel input. Returns a function that disconnects it. */
export function connectPointer(stage: HTMLElement, target: InputTarget): () => void {
  const pointers = new Map<number, { x: number; y: number }>();
  let dragging = false;
  let travelled = 0;
  let velocity = 0;
  let lastMove = 0;

  const along = (dx: number, dy: number) => (target.isHorizontal() ? dx : dy);

  const pinch = () => {
    const [a, b] = [...pointers.values()];
    if (!a || !b) return null;
    return {
      distance: Math.max(Math.hypot(a.x - b.x, a.y - b.y), 1),
      x: (a.x + b.x) / 2,
      y: (a.y + b.y) / 2,
    };
  };

  const onDown = (event: PointerEvent) => {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    target.stop();
    if (pointers.size === 0) {
      dragging = false;
      travelled = 0;
    }
    velocity = 0;
    if (pointers.size < 2) pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
  };

  const onMove = (event: PointerEvent) => {
    const last = pointers.get(event.pointerId);
    if (!last) return;
    const before = pinch();
    const delta = along(event.clientX - last.x, event.clientY - last.y);
    travelled += Math.hypot(event.clientX - last.x, event.clientY - last.y);
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (!dragging) {
      if (travelled < DRAG_THRESHOLD && !before) return;
      dragging = true;
      stage.classList.add('cg-dragging');
      // Capturing sooner would stop plain clicks from reaching the events.
      for (const id of pointers.keys()) stage.setPointerCapture?.(id);
    }
    const after = pinch();
    if (before && after) {
      target.panBy(along(after.x - before.x, after.y - before.y));
      target.zoomAt(after.distance / before.distance, after.x, after.y);
      return;
    }
    target.panBy(delta);
    const elapsed = Math.max(event.timeStamp - lastMove, 1);
    lastMove = event.timeStamp;
    velocity = velocity * 0.6 + (delta / elapsed) * 0.4;
  };

  const onUp = (event: PointerEvent) => {
    if (!pointers.delete(event.pointerId) || pointers.size > 0) {
      velocity = 0;
      return;
    }
    stage.classList.remove('cg-dragging');
    const paused = event.timeStamp - lastMove > 60;
    if (dragging && !paused && event.type === 'pointerup') target.release(velocity);
  };

  // A drag that ends on an event is not a click on it.
  const onClick = (event: MouseEvent) => {
    if (dragging && event.detail > 0) event.stopPropagation();
    dragging = false;
  };

  const onWheel = (event: WheelEvent) => {
    event.preventDefault();
    target.stop();
    const unit = event.deltaMode === 1 ? LINE_HEIGHT : event.deltaMode === 2 ? 400 : 1;
    const dx = event.deltaX * unit;
    const dy = event.deltaY * unit;
    if (!event.ctrlKey && (event.shiftKey || Math.abs(dx) > Math.abs(dy))) {
      target.panBy(-(Math.abs(dx) > Math.abs(dy) ? dx : dy));
      return;
    }
    // Trackpad pinches arrive as small wheel movements with ctrlKey set.
    const speed = event.ctrlKey && Math.abs(dy) < 50 ? 0.01 : 0.002;
    target.zoomAt(Math.exp(-dy * speed), event.clientX, event.clientY);
  };

  stage.addEventListener('pointerdown', onDown);
  stage.addEventListener('pointermove', onMove);
  stage.addEventListener('pointerup', onUp);
  stage.addEventListener('pointercancel', onUp);
  stage.addEventListener('click', onClick, true);
  stage.addEventListener('wheel', onWheel, { passive: false });
  // The mouse can leave before a drag starts, when it isn't captured yet.
  const onLeave = (event: PointerEvent) => {
    if (!dragging) pointers.delete(event.pointerId);
  };
  stage.addEventListener('pointerleave', onLeave);

  return () => {
    stage.removeEventListener('pointerdown', onDown);
    stage.removeEventListener('pointermove', onMove);
    stage.removeEventListener('pointerup', onUp);
    stage.removeEventListener('pointercancel', onUp);
    stage.removeEventListener('click', onClick, true);
    stage.removeEventListener('wheel', onWheel);
    stage.removeEventListener('pointerleave', onLeave);
  };
}
