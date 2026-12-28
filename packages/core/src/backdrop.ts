import type { Tick } from './calendar.js';
import { Slot, type EraProps } from './components.js';
import type { TrackCard } from './cards.js';
import { add, addSvg, setText } from './dom.js';
import { fade, setBox, translate } from './draw.js';
import { BAR_ROW, bandOf, ERA_ROW, type EraPlace, type Places } from './places.js';
import { LINE, OFFSCREEN, type Scene } from './scene.js';
import { isImage, paint, type Look } from './theme.js';

type PoolKind = 'era' | 'stretch' | 'break' | 'tick' | 'track' | 'bar' | 'dot';

/** Keeps two stretches of the line apart. */
const COVER_GAP = 1.5;
const LEAST_COVER = 4;
const TICK_GAP = { horizontal: 96, vertical: 56 };

/** Draws everything on the stage except the cards. Screen readers skip all of it. */
export class Backdrop {
  /** Holds what belongs to each track. The cards go in here too. */
  readonly tracks: HTMLElement;
  private readonly line: HTMLElement;
  private readonly covers: SVGElement;
  private readonly gaps: SVGElement;
  /** What the line was last drawn from, when it bends. */
  private curve = '';
  private readonly layers: Record<PoolKind, HTMLElement>;
  private readonly pools: Record<PoolKind, HTMLElement[]> = {
    era: [],
    stretch: [],
    break: [],
    tick: [],
    track: [],
    bar: [],
    dot: [],
  };
  /** Custom era bands, by era. */
  private readonly eraSlots = new Map<string, Slot<EraProps>>();
  private readonly names = new Map<string, number>();
  /** The names of the tracks, when they have a column of their own. */
  readonly trackNames: HTMLElement;

  constructor(private readonly stage: HTMLElement) {
    const layer = (parent: HTMLElement) => {
      const node = add(parent, 'div');
      node.setAttribute('aria-hidden', 'true');
      return node;
    };
    const era = layer(stage);
    this.line = add(stage, 'div', 'cg-line');
    const [stretch, broken, tick] = [layer(stage), layer(stage), layer(stage)];
    this.tracks = add(stage, 'div', 'cg-tracks');
    const [track, bar] = [layer(this.tracks), layer(this.tracks)];
    this.covers = addSvg(this.tracks, 'svg');
    this.covers.setAttribute('class', 'cg-covers');
    this.covers.setAttribute('aria-hidden', 'true');
    this.gaps = addSvg(this.covers, 'path', { class: 'cg-edge' });
    const dot = layer(this.tracks);
    // Outside the stage, so that the cards go under the names and not over them.
    this.trackNames = add(stage.parentElement!, 'div', 'cg-track-names');
    this.trackNames.setAttribute('aria-hidden', 'true');
    this.trackNames.hidden = true;
    this.layers = { era, stretch, break: broken, tick, track, bar, dot };
  }

  /** `cards` are the ones at this zoom, on screen or not. */
  render(
    scene: Scene,
    eras: readonly EraPlace[],
    places: Places,
    cards: readonly TrackCard[],
  ): void {
    const { horizontal, length, breadth } = scene;
    const { lineAt, start } = places;
    this.renderLine(scene, lineAt);
    setBox(this.tracks, horizontal, 0, start, length, Math.max(breadth - start, 0));
    this.renderEras(scene, eras);
    this.renderStretches(scene, places);
    this.renderBreaks(scene, lineAt);
    this.renderTicks(scene, places);
    this.renderTracks(scene, places);
    this.renderTrackNames(scene, places, this.stage.offsetTop);
    this.renderSpans(scene, places);
    this.renderCovers(scene, places, cards);
  }

  private renderLine({ horizontal, length, look }: Scene, lineAt: number) {
    const { line: width, wave, stripe } = look;
    setBox(this.line, horizontal, 0, lineAt - (width - LINE) / 2, length, width);
    const curve = wave
      ? [horizontal, Math.ceil(length), width, ...Object.values({ ...wave, ...stripe })].join(':')
      : '';
    if (curve !== this.curve) {
      this.curve = curve;
      this.line.classList.toggle('cg-curved', wave !== null);
      this.line.replaceChildren();
      if (wave) this.drawCurve(horizontal, length, look);
    }
    const picture = this.line.firstElementChild as SVGElement | null;
    if (picture) picture.style.transform = translate(horizontal, -look.phase, 0);
  }

  /** Longer than the screen by one bend at each end, so that it can move along without a gap. */
  private drawCurve(horizontal: boolean, room: number, { line: width, wave, stripe }: Look) {
    const { size, length } = wave!;
    let path = '';
    let end = -length;
    for (let along = -length; along <= room + length + 8; along += 8) {
      end = along;
      const across = (width / 2 + size * Math.sin((along / length) * 2 * Math.PI)).toFixed(2);
      path += `${path ? 'L' : 'M'}${horizontal ? `${along} ${across}` : `${across} ${along}`}`;
    }
    const picture = addSvg(this.line, 'svg');
    // The edge is a wider line underneath.
    addSvg(picture, 'path', { d: path, class: 'cg-edge', 'stroke-width': width + 2 });
    addSvg(picture, 'path', { d: path, 'stroke-width': width });
    if (!stripe) return;
    // Every bend has the same number of dashes, so that they still meet when the line moves along.
    const { dash, gap } = stripe;
    const step = length / Math.max(Math.round(length / (dash + gap)), 1);
    const long = (step * dash) / (dash + gap);
    addSvg(picture, 'path', {
      d: path,
      class: 'cg-stripe',
      'stroke-width': stripe.width,
      pathLength: end + length,
      'stroke-dasharray': `${long} ${step - long}`,
    });
  }

  /** Forgets how long the eras' names are, because the font may have changed. */
  forgetNames(): void {
    this.names.clear();
  }

  /** How much room an era's name takes along the line. Measuring is slow, so it is only done once. */
  private nameLength(label: HTMLElement, horizontal: boolean): number {
    const key = `${horizontal}:${label.textContent}`;
    let length = this.names.get(key);
    if (length === undefined) {
      label.hidden = false;
      label.style.width = label.style.height = 'max-content';
      const { width, height } = label.getBoundingClientRect();
      // A little more, because rounding down would cut the name short.
      length = Math.ceil(horizontal ? width : height) + 1;
      this.names.set(key, length);
    }
    return length;
  }

  /** Takes away the custom era bands, so that they are made again. */
  clearEras(): void {
    for (const slot of this.eraSlots.values()) {
      slot.clear();
      slot.element.remove();
    }
    this.eraSlots.clear();
  }

  /** Puts each name level with its track. The cards already say which track they are in. */
  private renderTrackNames({ look, namesBeside }: Scene, { tracks, start }: Places, top: number) {
    this.trackNames.hidden = !namesBeside;
    if (!namesBeside) return;
    this.trackNames.style.top = `${top + start}px`;
    while (this.trackNames.childElementCount > tracks.length) this.trackNames.lastChild!.remove();
    tracks.forEach(({ track, from, size }, i) => {
      const name = this.trackNames.children[i] ?? add(this.trackNames, 'div');
      (name as HTMLElement).style.top = `${from}px`;
      (name as HTMLElement).style.height = `${size}px`;
      paint(name as HTMLElement, look.tag(track.id).color);
      setText(name, track.label);
    });
  }

  private renderTracks({ horizontal, length, look, split }: Scene, places: Places) {
    const shown = split ? places.tracks : [];
    const nodes = this.pool('track', shown.length);
    shown.forEach(({ track, from, size, lineAt }, i) => {
      const node = nodes[i]!;
      setBox(node, horizontal, 0, from, length, size);
      node.style.setProperty('--cg-line-at', `${lineAt - from - LINE / 2}px`);
      const { color, icon } = look.tag(track.id);
      paint(node, color);
      setText(
        node.firstElementChild!,
        icon && !isImage(icon) ? `${icon} ${track.label}` : track.label,
      );
    });
  }

  /** Reuses elements between frames. Returns `count` elements of one kind. */
  private pool(kind: PoolKind, count: number): HTMLElement[] {
    const nodes = this.pools[kind];
    while (nodes.length < count) {
      const node = this.line.ownerDocument.createElement('div');
      node.className = `cg-${kind === 'bar' ? 'span' : kind}`;
      if (kind !== 'dot' && kind !== 'bar') {
        node.append(this.line.ownerDocument.createElement('span'));
      }
      this.layers[kind].append(node);
      nodes.push(node);
    }
    for (const extra of nodes.splice(count)) extra.remove();
    return nodes;
  }

  private renderEras(scene: Scene, items: readonly EraPlace[]) {
    const { horizontal, axis, length, breadth } = scene;
    const { left } = scene.open.camera;
    const nodes = this.pool('era', items.length);
    const custom = scene.components.era;
    const seen = new Set<string>();
    items.forEach(({ era, from, to, row, tint, color }, i) => {
      const node = nodes[i]!;
      // Browsers can't draw boxes millions of pixels long, so only the visible part is.
      const start = Math.max(from - left, -OFFSCREEN);
      const end = Math.min(to - left, length + OFFSCREEN);
      setBox(node, horizontal, start, 0, end - start, breadth);
      node.dataset['tint'] = String(tint);
      paint(node, color, '--cg-era');
      node.style.setProperty('--cg-row', `${row * ERA_ROW}px`);
      const soft = [axis.at(era.startLatest) - left, axis.at(era.endEarliest, true) - left];
      fade(node, horizontal, start, end, soft[0]!, soft[1]!);
      const label = node.firstElementChild as HTMLElement;
      const visible = Math.min(end, length) - Math.max(start, 0);
      // The name stays in view for as long as its era does.
      node.classList.toggle('cg-custom', custom !== undefined);
      if (custom) {
        seen.add(era.id);
        label.hidden = true;
        let slot = this.eraSlots.get(era.id);
        if (!slot) this.eraSlots.set(era.id, (slot = new Slot(add(node, 'div'))));
        // The bands are reused as eras come and go, but each era keeps its own element.
        if (slot.element.parentElement !== node) node.append(slot.element);
        // Only the part on screen, so that whatever it says can be seen.
        const from = Math.max(-start, 0);
        setBox(slot.element, horizontal, from, 0, Math.max(visible, 0), breadth);
        slot.show(custom, { era, color });
        return;
      }
      setText(label, era.title);
      const room = this.nameLength(label, horizontal);
      // A name that doesn't fit in its era is left out until there is room, not cut short.
      label.hidden = row < 0 || room > to - from;
      node.classList.toggle('cg-unnamed', label.hidden);
      // At the end of its era, the name leaves with it.
      const along = Math.min(Math.max(-start, 0), end - start - room);
      setBox(label, horizontal, along, Math.max(row, 0) * ERA_ROW, room, ERA_ROW);
    });
    for (const [id, slot] of this.eraSlots) {
      if (seen.has(id)) continue;
      slot.clear();
      slot.element.remove();
      this.eraSlots.delete(id);
    }
  }

  private renderStretches(scene: Scene, { lineAt, datesBefore }: Places) {
    const { axis, horizontal, length } = scene;
    const { level, camera } = scene.open;
    const band = bandOf(horizontal);
    // When everything shares one date the order is all there is, and there is no gap to mark.
    const shown = level.ordered && !level.events[0]?.undated ? [] : level.stretches;
    const nodes = this.pool('stretch', shown.length);
    shown.forEach((_, i) => {
      const node = nodes[i]!;
      const start = Math.max(axis.stretchStarts[i]! - camera.left, -OFFSCREEN);
      const finish = axis.stretchStarts[i]! + axis.stretchLengths[i]! - camera.left;
      const end = Math.min(finish, length + OFFSCREEN);
      node.hidden = end <= start;
      setBox(node, horizontal, start, lineAt - 6, Math.max(end - start, 0), 14);
      const label = node.firstElementChild as HTMLElement;
      setText(label, 'Undated');
      label.style.transform = horizontal
        ? `translate(-50%, ${(band - 16) / 2 + 8}px)`
        : this.besideLine(14, datesBefore);
    });
  }

  /** Moves a label to the side of a vertical line that has room for it. */
  private besideLine(gap: number, datesBefore: number): string {
    return datesBefore > 0
      ? `translate(calc(-100% - ${datesBefore}px), -50%)`
      : `translate(${gap}px, -50%)`;
  }

  /** Marks where empty time has been shortened. */
  private renderBreaks({ axis, horizontal, length: room, open }: Scene, lineAt: number) {
    const { left } = open.camera;
    const shown = axis.breaks
      .map(({ start, length }) => ({ from: axis.at(start) - left, length }))
      .filter(({ from, length }) => from + length > 0 && from < room);
    const nodes = this.pool('break', shown.length);
    shown.forEach(({ from, length }, i) => {
      setBox(nodes[i]!, horizontal, from + length / 2 - 5, lineAt - 7, 10, 14);
    });
  }

  private renderTicks(scene: Scene, { lineAt, datesBefore }: Places) {
    const { axis, horizontal, dates } = scene;
    const { level, camera } = scene.open;
    const band = bandOf(horizontal);
    const gap = TICK_GAP[horizontal ? 'horizontal' : 'vertical'];
    const ticks = level.ordered || dates.start === dates.end ? [] : ticksBetween(scene, gap);
    const nodes = this.pool('tick', ticks.length);
    ticks.forEach((tick, i) => {
      const node = nodes[i]!;
      const label = node.firstElementChild as HTMLElement;
      node.classList.toggle('cg-major', tick.major);
      node.style.transform = translate(horizontal, axis.at(tick.time) - camera.left, lineAt);
      setText(label, tick.label);
      label.style.transform = horizontal
        ? `translate(-50%, ${(band - 16) / 2 + 2}px)`
        : this.besideLine(8, datesBefore);
    });
  }

  private renderSpans(scene: Scene, places: Places) {
    const { axis, horizontal, length, look, matches } = scene;
    const { camera, selected } = scene.open;
    const items = places.tracks.flatMap(({ bars, lineAt, track }) =>
      bars.map((bar) => ({ ...bar, lineAt, track: track.id })),
    );
    const nodes = this.pool('bar', items.length);
    items.forEach(({ event, from, to, row, lineAt, track }, i) => {
      const node = nodes[i]!;
      const start = Math.max(from - camera.left, -OFFSCREEN);
      const end = Math.min(to - camera.left, length + OFFSCREEN);
      setBox(node, horizontal, start, lineAt - (row + 1) * BAR_ROW, end - start, BAR_ROW - 3);
      node.dataset['event'] = event.id;
      node.dataset['track'] = track;
      paint(node, look.event(event).color);
      node.classList.toggle('cg-selected', event.id === selected);
      node.classList.toggle('cg-faded', matches?.has(event.id) === false);
      const solidFrom = event.span ? axis.at(event.startLatest) : (from + to) / 2;
      const solidTo = event.span ? axis.at(event.endEarliest, true) : (from + to) / 2;
      fade(node, horizontal, start, end, solidFrom - camera.left, solidTo - camera.left);
    });
  }

  /** Colours the stretch of the line that each card stands for, and marks where its main event is. */
  private renderCovers(scene: Scene, places: Places, cards: readonly TrackCard[]) {
    const { horizontal, length, look } = scene;
    const { camera, level } = scene.open;
    const covers: { path: string; color: string | null }[] = [];
    let whole = '';
    const dots: { at: number; lineAt: number; color: string | null }[] = [];
    for (const card of cards) {
      const [from, to] = [card.from - camera.left, card.to - camera.left];
      if (to < -OFFSCREEN || from > length + OFFSCREEN) continue;
      const lead = level.events[card.lead]!;
      const color = (card.chapter && look.eraMark(card.chapter.id).color) ?? look.event(lead).color;
      const lineAt = places.tracks[card.track]!.lineAt + LINE / 2;
      if (card.members.length > 1) {
        const start = Math.max(from + COVER_GAP, -OFFSCREEN);
        const end = Math.min(to - COVER_GAP, length + OFFSCREEN);
        if (end > start) {
          covers.push({ path: pathAlong(scene, start, end, lineAt), color });
          whole += pathAlong(scene, start - COVER_GAP, end + COVER_GAP, lineAt);
        }
      }
      // An era is the whole stretch, and not one place on it.
      if (!card.chapter) dots.push({ at: card.at - camera.left, lineAt, color });
    }
    // The edges of a road stay in sight.
    const width = Math.max(look.stripe ? look.line - 1 : look.line, LEAST_COVER);
    // Shows between two stretches.
    this.gaps.setAttribute('d', whole);
    this.gaps.setAttribute('stroke-width', String(width));
    while (this.covers.childElementCount > covers.length + 1) this.covers.lastChild!.remove();
    covers.forEach(({ path, color }, i) => {
      const node = (this.covers.children[i + 1] ?? addSvg(this.covers, 'path')) as SVGElement;
      node.setAttribute('d', path);
      node.setAttribute('stroke-width', String(width));
      paint(node, color);
    });
    const nodes = this.pool('dot', dots.length);
    dots.forEach(({ at, lineAt, color }, i) => {
      paint(nodes[i]!, color);
      nodes[i]!.style.transform = translate(horizontal, at, lineAt + look.bend(at));
    });
  }
}

/** Follows the line, wherever that bends. */
function pathAlong(
  { horizontal, look }: Scene,
  start: number,
  end: number,
  lineAt: number,
): string {
  const step = look.wave?.size ? 8 : Infinity;
  let path = '';
  for (let at = start; ; at = Math.min(at + step, end)) {
    const across = (lineAt + look.bend(at)).toFixed(2);
    const along = at.toFixed(2);
    path += `${path ? 'L' : 'M'}${horizontal ? `${along} ${across}` : `${across} ${along}`}`;
    if (at >= end) return path;
  }
}

/** The marks for the dates on screen, without any for shortened gaps. */
function ticksBetween({ axis, model, dates: { start, end } }: Scene, gap: number): Tick[] {
  const { calendar } = model;
  const ticks: Tick[] = [];
  let from = start;
  for (const skipped of [...axis.breaks, { start: end, end }]) {
    const to = Math.min(skipped.start, end);
    if (to > from) {
      for (const tick of calendar.ticks(from, to, gap / axis.scale)) {
        const last = ticks[ticks.length - 1];
        // The marks on either side of a break can be too close together.
        if (last && axis.at(tick.time) - axis.at(last.time) < gap * 0.7) {
          if (last.major || !tick.major) continue;
          ticks.pop();
        }
        ticks.push(tick);
      }
    }
    from = Math.max(from, skipped.end);
  }
  return ticks;
}
