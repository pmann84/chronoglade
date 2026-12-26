// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { topLevel } from '../src/axis';
import { parseTimeline, TimelineDataError, type TimelineDefinition } from '../src/data';
import { SearchIndex } from '../src/search';
import { hideAllBut, splitIntoTracks, tagFilter, withoutTag } from '../src/tags';
import { addFormatted, safeUrl } from '../src/text';
import { Viewport } from '../src/viewport';

const definition: TimelineDefinition = {
  title: 'Test',
  tagGroups: [{ id: 'theatre', label: 'Theatres' }],
  tags: [
    { id: 'pacific', label: 'Pacific', group: 'theatre' },
    { id: 'europe', label: 'Europe', group: 'theatre' },
    { id: 'battle', label: 'Battles' },
  ],
  events: [
    { id: 'midway', title: 'Midway', date: '1942-06-04', tags: ['pacific', 'battle'] },
    { id: 'dday', title: 'D-Day', date: '1944-06-06', tags: ['europe', 'battle'] },
    { id: 'cairo', title: 'Cairo talks', date: '1943-11-22', tags: ['europe', 'pacific'] },
    { id: 'plain', title: 'Fëanor’s birth', date: '1941', summary: 'No tags here' },
  ],
};
const model = parseTimeline(definition);
const shown = (...hidden: string[]) =>
  model.events.filter(tagFilter(model, new Set(hidden))).map((event) => event.id);

describe('tags', () => {
  it('needs a shown tag in every group', () => {
    expect(shown()).toEqual(['plain', 'midway', 'cairo', 'dday']);
    expect(shown('pacific')).toEqual(['plain', 'cairo', 'dday']);
    expect(shown('pacific', 'europe')).toEqual(['plain']);
    expect(shown('battle')).toEqual(['plain', 'cairo']);
    expect(shown(withoutTag('theatre'))).toEqual(['midway', 'cairo', 'dday']);
  });

  it('ignores a group with everything hidden once something is picked in another', () => {
    const noTheatre = ['pacific', 'europe', withoutTag('theatre')];
    expect(shown(...noTheatre)).toEqual([]);
    expect(shown(...noTheatre, withoutTag(null))).toEqual(['midway', 'dday']);
    expect(shown(...noTheatre, 'battle', withoutTag(null))).toEqual([]);
  });

  it('shows only the events with the tags that are asked for', () => {
    const only = (...ids: string[]) => shown(...hideAllBut(model, ids));
    expect(only('pacific')).toEqual(['midway', 'cairo']);
    expect(only('pacific', 'battle')).toEqual(['midway']);
    expect(only('pacific', 'europe', 'battle')).toHaveLength(4);
    expect(only()).toEqual([]);
  });

  it('puts an event in the track of each of its tags, and the rest in a track of their own', () => {
    const tracks = splitIntoTracks(model.events, model.tags.slice(0, 2));
    const ids = tracks.map(({ label, members }) => [
      label,
      members.map((i) => model.events[i]!.id),
    ]);
    expect(ids).toEqual([
      ['Pacific', ['midway', 'cairo']],
      ['Europe', ['cairo', 'dday']],
      ['Other', ['plain']],
    ]);
  });

  it('reads how the timeline should open, and reports what does not exist', () => {
    const view = { splitBy: 'theatre', tags: ['europe'], hide: ['eras'] };
    expect(parseTimeline({ ...definition, view }).opening).toEqual(view);
    const wrong = { splitBy: 'nothing', tags: ['nobody'], hide: ['everything'] };
    try {
      parseTimeline({ ...definition, view: wrong });
      expect.unreachable();
    } catch (error) {
      expect((error as TimelineDataError).problems.map((p) => p.path)).toEqual([
        'view.splitBy',
        'view.tags',
        'view.hide',
      ]);
    }
  });
});

describe('search', () => {
  const find = (query: string) => {
    const found = new SearchIndex(model).find(query, model.events);
    return found && [...found];
  };

  it('needs every word, in any order, and ignores accents and capitals', () => {
    expect(find('FEANOR')).toEqual(['plain']);
    expect(find('talks cairo')).toEqual(['cairo']);
    expect(find('cairo midway')).toEqual([]);
  });

  it('looks in the summary, the date and the names of tags', () => {
    expect(find('no tags')).toEqual(['plain']);
    expect(find('june 1944')).toEqual(['dday']);
    expect(find('pacific')).toEqual(['midway', 'cairo']);
  });

  it('is off when there are no words', () => {
    expect(find('  ')).toBeNull();
  });
});

describe('formatted text', () => {
  const html = (text: string) => {
    const node = document.createElement('div');
    addFormatted(node, text);
    return node.innerHTML;
  };

  it('writes paragraphs, lists, bold, italic and links', () => {
    expect(html('One **two**\nthree\n\n- *a*\n- b')).toBe(
      '<p>One <strong>two</strong> three</p><ul><li><em>a</em></li><li>b</li></ul>',
    );
    expect(html('[x](https://example.com)')).toContain('href="https://example.com/"');
  });

  it('opens web pages in a new tab, and says so', () => {
    const link = (url: string) => {
      const node = document.createElement('div');
      addFormatted(node, `[x](${url})`);
      return node.querySelector('a')!;
    };
    expect(link('https://example.com').target).toBe('_blank');
    expect(link('https://example.com').rel).toBe('noopener');
    expect(link('https://example.com').textContent).toBe('x (opens in a new tab)');
    expect(link('mailto:a@example.com').target).toBe('');
    expect(link('mailto:a@example.com').textContent).toBe('x');
  });

  it('never runs anything from the data', () => {
    expect(html('<img src=x onerror=alert(1)>')).toBe('<p>&lt;img src=x onerror=alert(1)&gt;</p>');
    expect(html('[x](javascript:alert`1`)')).toBe('<p>x</p>');
    expect(safeUrl('data:text/html,hi', document, 'link')).toBeNull();
  });

  it('leaves lone stars alone', () => {
    expect(html('2 * 3 * 4')).toBe('<p>2 * 3 * 4</p>');
  });
});

describe('overview window', () => {
  const data = parseTimeline({
    title: 'Test',
    events: [
      { title: 'Myth', position: 'start' },
      { title: 'Start', date: '1000' },
      { title: 'End', date: '2000' },
    ],
  });
  const viewport = new Viewport(topLevel(data), { length: 1000, cardLength: 186 });

  it('puts the edges of the screen where the ends of the window are dragged', () => {
    const { length } = viewport.fitAxis;
    for (const [from, to] of [
      [length * 0.4, length * 0.6],
      [length * 0.05, length * 0.5],
      [length * 0.8, length * 0.81],
    ] as const) {
      const edges = viewport.edges(viewport.cover(viewport.fit, from, to));
      expect(edges.from).toBeCloseTo(from, 1);
      expect(edges.to).toBeCloseTo(to, 1);
    }
  });

  it('moves without changing the zoom', () => {
    const near = viewport.zoom(viewport.fit, 8, 500);
    const moved = viewport.moveAlong(near, 500);
    expect(moved.scale).toBe(near.scale);
    expect(viewport.edges(moved).from).toBeCloseTo(500, 1);
  });
});
