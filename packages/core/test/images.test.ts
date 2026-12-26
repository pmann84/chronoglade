// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { createTimeline, type ImageDefinition } from '../src/index';

const event = (id: string, date: string, images?: ImageDefinition[]) => ({
  id,
  title: id,
  date,
  ...(images && { images }),
});
const data = {
  title: 'Test',
  events: [
    event('both', '1900', [
      { src: 'https://a.test/big.jpg', thumbnail: 'https://a.test/small.jpg', alt: 'A ship' },
    ]),
    event('one', '1920', [
      { src: 'https://a.test/one.jpg', alt: 'A boat', caption: 'By [Ann](https://ann.test)' },
    ]),
    event('unsafe', '1940', [{ src: 'javascript:alert(1)', alt: 'No' }]),
    event('none', '1960'),
  ],
};
const picture = (id: string) =>
  document.querySelector<HTMLImageElement>(`[data-event="${id}"] .cg-picture`)!;

beforeEach(() => {
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(1000);
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(600);
});
afterEach(() => {
  vi.restoreAllMocks();
  document.body.replaceChildren();
});

it('shows an event’s first image on its card', () => {
  createTimeline(document.body, { data });
  expect(picture('both').src).toBe('https://a.test/small.jpg');
  expect(picture('one').src).toBe('https://a.test/one.jpg');
  expect(picture('one').hidden).toBe(false);
  expect(picture('unsafe').hidden).toBe(true);
  expect(picture('none').hidden).toBe(true);
  picture('one').dispatchEvent(new Event('error'));
  expect(picture('one').hidden).toBe(true);
});

it('shows the whole image and its caption in the details, which can be made bigger', () => {
  const timeline = createTimeline(document.body, { data });
  const details = document.querySelector<HTMLElement>('.cg-details')!;
  const button = (label: string) =>
    details.querySelector<HTMLButtonElement>(`[aria-label="${label}"]`);
  timeline.open('one');
  expect(details.querySelector('img')!.alt).toBe('A boat');
  expect(details.querySelector('figcaption')!.textContent).toMatch(/^By Ann/);
  expect(details.querySelector<HTMLAnchorElement>('figcaption a')!.href).toBe('https://ann.test/');

  button('Make details bigger')!.click();
  expect(button('Make details smaller')).not.toBeNull();
  // Moving on keeps the size.
  button('Previous event')!.click();
  expect(details.querySelector('img')!.src).toBe('https://a.test/big.jpg');
  expect(button('Make details smaller')).not.toBeNull();

  const escape = () =>
    details.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  escape();
  expect(button('Make details bigger')).not.toBeNull();
  expect(details.hidden).toBe(false);
  escape();
  expect(details.hidden).toBe(true);
});
