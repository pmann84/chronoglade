// @vitest-environment jsdom
import type { Timeline as CoreTimeline } from 'chronoglade';
import { act, StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { expect, it } from 'vitest';
import { Timeline } from '../src/index';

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
