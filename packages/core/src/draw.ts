/** Positions along and across the direction of time, turned into places on the page. */

export function translate(horizontal: boolean, along: number, across: number): string {
  const [x, y] = horizontal ? [along, across] : [across, along];
  return `translate(${x.toFixed(2)}px, ${y.toFixed(2)}px)`;
}

export function setBox(
  node: HTMLElement,
  horizontal: boolean,
  along: number,
  across: number,
  length: number,
  depth: number,
): void {
  const [left, top, width, height] = horizontal
    ? [along, across, length, depth]
    : [across, along, depth, length];
  Object.assign(node.style, {
    left: `${left}px`,
    top: `${top}px`,
    width: `${width}px`,
    height: `${height}px`,
  });
}

/** Fades the ends of a bar, between its edges and where it is certain. */
export function fade(
  node: HTMLElement,
  horizontal: boolean,
  start: number,
  end: number,
  solidFrom: number,
  solidTo: number,
): void {
  const soft = solidFrom > start + 0.5 || solidTo < end - 0.5;
  const mask = soft
    ? `linear-gradient(to ${horizontal ? 'right' : 'bottom'}, transparent, ` +
      `#000 ${(solidFrom - start).toFixed(1)}px, #000 ${(solidTo - start).toFixed(1)}px, transparent)`
    : '';
  if (node.style.maskImage !== mask) node.style.maskImage = mask;
}
