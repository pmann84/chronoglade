// @vitest-environment jsdom
import type { Timeline as CoreTimeline } from 'chronoglade';
import { act, createContext, StrictMode, useContext, useEffect } from 'react';
import { createRoot } from 'react-dom/client';
import { expect, it, vi } from 'vitest';
import { Timeline, type CardProps, type Components } from '../src/index';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

it('shows one timeline, follows new data and cleans up', () => {
  const host = document.body.appendChild(document.createElement('div'));
  const root = createRoot(host);
  const ref: { current: CoreTimeline | null } = { current: null };
  const show = (title: string) =>
    act(() =>
      root.render(
        <StrictMode>
          <Timeline ref={ref} data={{ title, events: [{ title: 'D-Day', date: '1944-06-06' }] }} />
        </StrictMode>,
      ),
    );

  show('First');
  expect(host.querySelectorAll('.chronoglade')).toHaveLength(1);
  expect(ref.current?.data.title).toBe('First');

  show('Second');
  expect(ref.current?.data.title).toBe('Second');
  expect(host.querySelector('[role=application]')?.getAttribute('aria-label')).toContain('Second');

  act(() => root.unmount());
  expect(host.innerHTML).toBe('');
});

it('draws cards with React components that can use context', () => {
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(1000);
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(600);
  const Greeting = createContext('none');
  const unmounted = vi.fn();
  function Card({ event, selected }: CardProps) {
    const greeting = useContext(Greeting);
    useEffect(() => unmounted, []);
    return (
      <b>
        {greeting} {event.title} {selected ? 'yes' : 'no'}
      </b>
    );
  }
  const data = { title: 'Test', events: [{ id: 'd', title: 'D-Day', date: '1944-06-06' }] };
  const host = document.body.appendChild(document.createElement('div'));
  const root = createRoot(host);
  const ref: { current: CoreTimeline | null } = { current: null };
  const show = (greeting: string, components: Components) =>
    act(() =>
      root.render(
        <Greeting value={greeting}>
          <Timeline ref={ref} data={data} components={components} />
        </Greeting>,
      ),
    );

  show('Hello', { card: Card });
  const card = () => host.querySelector('.cg-card')!;
  expect(card().textContent).toBe('Hello D-Day no');
  act(() => ref.current!.select('d'));
  expect(card().textContent).toBe('Hello D-Day yes');
  show('Bye', { card: Card });
  expect(card().textContent).toBe('Bye D-Day yes');
  // Selecting it kept the same component, rather than starting again.
  expect(unmounted).not.toHaveBeenCalled();

  show('Bye', {});
  expect(unmounted).toHaveBeenCalledOnce();
  expect(card().querySelector('b')).toBeNull();
  expect(card().textContent).toContain('D-Day');
  act(() => root.unmount());
  expect(host.innerHTML).toBe('');
  vi.restoreAllMocks();
});
