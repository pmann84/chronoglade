import type { CardProps } from 'chronoglade-react';

const LIFTOFF = Date.parse('1969-07-16T13:32Z');

/** Shows the time before or after liftoff, as mission control counted it, instead of the date. */
export function MissionCard({ event, icon, selected, match }: CardProps) {
  const { date } = event.definition;
  const time = Date.parse(`${typeof date === 'string' ? date : ''}Z`) - LIFTOFF;
  const minutes = Math.floor(Math.abs(time) / 60_000);
  const clock = `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, '0')}`;
  const image = event.definition.images?.[0];
  const state = [selected && 'selected', match === true && 'found', match === false && 'faded'];
  return (
    <div className={['mission', ...state].filter(Boolean).join(' ')}>
      <time>
        T{time < 0 ? '−' : '+'}
        {clock} <i aria-hidden="true">{icon}</i>
      </time>
      <span>{event.title}</span>
      {/* The details describe it. A picture that can't load leaves its place empty. */}
      {image && (
        <img
          key={image.src}
          src={image.thumbnail ?? image.src}
          alt=""
          draggable={false}
          loading="lazy"
          onError={({ currentTarget }) => (currentTarget.hidden = true)}
        />
      )}
    </div>
  );
}
