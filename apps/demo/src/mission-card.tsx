import type { CardProps } from 'chronoglade-react';

const LIFTOFF = Date.parse('1969-07-16T13:32Z');

/** Shows the time since liftoff, as mission control counted it, instead of the date. */
export function MissionCard({ event, selected, match }: CardProps) {
  const { date } = event.definition;
  const minutes = Math.floor((Date.parse(`${String(date)}Z`) - LIFTOFF) / 60_000);
  const clock = `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, '0')}`;
  const state = [selected && 'selected', match === true && 'found', match === false && 'faded'];
  return (
    <div className={['mission', ...state].filter(Boolean).join(' ')}>
      <time>T+{clock}</time>
      <span>{event.title}</span>
    </div>
  );
}
