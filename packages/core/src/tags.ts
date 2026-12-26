import type { TimelineEvent, TimelineModel, TimelineTag } from './data.js';

/**
 * Stands for the events with no tag in a group, wherever a list of tag ids is
 * used. It starts with a line break so that it can't match a real id.
 */
export const withoutTag = (group: string | null): string => `\n${group ?? ''}`;

/**
 * Makes a test for whether an event is shown while some tags are hidden.
 *
 * An event needs a shown tag in every group. So hiding "Pacific" hides an event
 * tagged "Pacific" and "battle", even though battles are shown, but not one that
 * is tagged with another theatre as well.
 *
 * A group with everything hidden doesn't count once something is picked in
 * another group. So someone who clears every tag and then picks one sees all the
 * events with that tag.
 */
export function tagFilter(
  model: TimelineModel,
  hidden: ReadonlySet<string>,
): (event: TimelineEvent) => boolean {
  const groups = new Map<string | null, Set<string>>();
  for (const { id, group } of model.tags) {
    if (!groups.has(group)) groups.set(group, new Set());
    groups.get(group)!.add(id);
  }
  // Only the groups with something hidden can make a difference.
  const filtered = [...groups].filter(
    ([group, ids]) => hidden.has(withoutTag(group)) || [...ids].some((id) => hidden.has(id)),
  );
  const picked = filtered.filter(
    ([group, ids]) =>
      [...ids].some((id) => !hidden.has(id)) ||
      // Hidden or not, this only matters if there are such events.
      (!hidden.has(withoutTag(group)) &&
        model.events.some((event) => !event.tags.some((id) => ids.has(id)))),
  );
  const active = picked.length > 0 ? picked : filtered;
  return ({ tags }) =>
    active.every(([group, ids]) => {
      const own = tags.filter((id) => ids.has(id));
      if (own.length === 0) return !hidden.has(withoutTag(group));
      return own.some((id) => !hidden.has(id));
    });
}

/**
 * Works out what to hide so that only events with some of these tags are
 * shown. Groups that none of the tags are in stay as they are, unless there
 * are no tags at all.
 */
export function hideAllBut(model: TimelineModel, ids: readonly string[]): Set<string> {
  const hidden = new Set<string>();
  // Every tag means everything, so that a list of what is shown can be passed back in.
  if (model.tags.every((tag) => ids.includes(tag.id))) return hidden;
  for (const group of new Set(model.tags.map((tag) => tag.group))) {
    const tags = model.tags.filter((tag) => tag.group === group).map((tag) => tag.id);
    if (ids.length > 0 && !tags.some((id) => ids.includes(id))) continue;
    hidden.add(withoutTag(group));
    for (const id of tags) if (!ids.includes(id)) hidden.add(id);
  }
  return hidden;
}

/** One of several parallel lines that share the same time axis. */
export interface Track {
  /** The id of its tag. Empty for events without a tag in the group, and when nothing is split. */
  id: string;
  label: string;
  /** Indexes of its events, in order. */
  members: number[];
}

/** Splits events into a track for each tag in a group. Events with two of the tags are in both. */
export function splitIntoTracks(
  events: readonly TimelineEvent[],
  tags: readonly TimelineTag[],
): Track[] {
  const tracks = tags.map((tag): Track => ({ id: tag.id, label: tag.label, members: [] }));
  const byTag = new Map(tracks.map((track) => [track.id, track]));
  const other: Track = { id: '', label: 'Other', members: [] };
  events.forEach((event, i) => {
    let found = false;
    for (const id of event.tags) {
      const track = byTag.get(id);
      if (!track) continue;
      track.members.push(i);
      found = true;
    }
    if (!found) other.members.push(i);
  });
  return [...tracks, other].filter((track) => track.members.length > 0);
}
