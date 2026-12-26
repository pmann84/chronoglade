import type { EventDefinition, TimelineDefinition } from 'chronoglade-react';

/** Makes a timeline of many events, bunched together the way real history is. */
export function stressTest(count: number): TimelineDefinition {
  // A fixed sequence, so that every run is the same.
  let seed = 1;
  const random = () => {
    seed = (seed * 48_271) % 2_147_483_647;
    return seed / 2_147_483_647;
  };
  const between = (low: number, high: number) => low + Math.floor(random() * (high - low + 1));
  const two = (n: number) => String(n).padStart(2, '0');

  const busyYears = Array.from({ length: 40 }, () => between(1000, 2000));
  const events: EventDefinition[] = Array.from({ length: count }, (_, i) => {
    const year = random() < 0.7 ? busyYears[between(0, 39)]! : between(1000, 2000);
    const date = `${year}-${two(between(1, 12))}-${two(between(1, 28))}`;
    return {
      title: `Event ${i + 1}`,
      date,
      ...(random() < 0.1 && { end: String(year + between(1, 5)) }),
      importance: random() < 0.02 ? 2 : 0,
    };
  });
  return { title: `${count.toLocaleString('en-GB')} generated events`, events };
}
