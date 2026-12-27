# The data format

A timeline is a JSON object with a title and a list of events. Each event needs a title and a date.

```json
{
  "title": "World War 2",
  "events": [{ "title": "D-Day", "date": "1944-06-06" }]
}
```

If something is wrong, Chronoglade throws a `TimelineDataError` that lists every problem and where it is, such as `events[3].date`. Fields it doesn't know are listed in `warnings` on the parsed data.

## Dates

| Written as                         | Means                                 |
| ---------------------------------- | ------------------------------------- |
| `1944`                             | The year                              |
| `1944-06`                          | The month                             |
| `1944-06-06`                       | The day                               |
| `1944-06-06T06:30`, `...T06:30:15` | The time, with no time zone           |
| `2560 BC`, `44-03-15 BC`, `AD 79`  | A year with its epoch before or after |

Years are never negative: write `2560 BC`, not `-2560`. BCE and CE also work. The real-world calendar is the Gregorian one for all of history, so convert Julian dates first if the exact day matters.

An event is placed at the start of its date, so `1944` sits at 1 January 1944.

An imprecise date is an object. It is drawn as a bar with soft edges, and `label` replaces the date on the card:

```json
{ "earliest": "2580 BC", "latest": "2560 BC", "label": "c. 2570 BC" }
```

## Events

| Field           | What it is                                                                                                                                                                                                                                                                                        |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `title`         | Required.                                                                                                                                                                                                                                                                                         |
| `date`          | Required, unless there is a `position`.                                                                                                                                                                                                                                                           |
| `position`      | For events outside counted time: `"start"`, `"end"`, `{ "before": id }` or `{ "after": id }`, where the id is an event's or an era's. These are evenly spaced in a dashed stretch of the line.                                                                                                    |
| `end`           | Makes the event a span, drawn as a bar.                                                                                                                                                                                                                                                           |
| `id`            | A name for this event that nothing else uses.                                                                                                                                                                                                                                                     |
| `summary`       | A sentence or two. The start of it is on the card when there is room.                                                                                                                                                                                                                             |
| `description`   | The full text, shown in the details panel. See [Formatting](#formatting).                                                                                                                                                                                                                         |
| `images`        | A list of `{ "src", "alt" }`. The first one is on the card, and all of them are in the details. Optional: `thumbnail`, a smaller copy for the card, and `caption`, which is shown under the image and can have links, like `description`. Each address can be on another site or in your own app. |
| `links`         | A list of `{ "url", "label" }`, shown in the details panel. Web and email addresses only.                                                                                                                                                                                                         |
| `tags`          | A list of tag ids, for filtering, tracks and search.                                                                                                                                                                                                                                              |
| `importance`    | A number. When there isn't room for every card, higher ones keep their own. Lower ones merge, or become dots when events are not grouped. Defaults to 0.                                                                                                                                          |
| `color`, `icon` | How its card, dot and bar look. Without them, it takes those of its first tag that has some. See [Colours and icons](#colours-and-icons).                                                                                                                                                         |
| `data`          | Anything your own components need. It is passed through untouched.                                                                                                                                                                                                                                |

## The rest of the timeline

| Field       | What it is                                                                                                                                                                                            |
| ----------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `view`      | How the timeline looks when it opens, described below.                                                                                                                                                |
| `calendar`  | A custom calendar, described below.                                                                                                                                                                   |
| `eras`      | Named periods, drawn as bands behind the events, as `{ "title", "start", "end", "id", "color", "parts" }`. Groups of events follow them. See [Eras and groups](#eras-and-groups).                     |
| `gaps`      | Empty times to shorten, as `{ "start", "end" }`. See [Shortening empty time](#shortening-empty-time).                                                                                                 |
| `tags`      | Details of each tag, as `{ "id", "label", "group", "color", "icon", "many" }`. `many` is what to call several events with the tag, such as "rulers". A tag that isn't listed uses its id as its name. |
| `tagGroups` | Groups of tags, as `{ "id", "label" }`. The timeline can be split into tracks by any group.                                                                                                           |

### Eras and groups

When there isn't room for every event, those in the same era go together, and a card never has events from two eras unless there is no room for a card for each era. A long era can have shorter ones inside it, one after the other:

```json
{
  "title": "New Kingdom",
  "start": "1550 BC",
  "end": "1070 BC",
  "parts": [
    { "title": "Eighteenth Dynasty", "start": "1550 BC", "end": "1296 BC" },
    { "title": "Nineteenth Dynasty", "start": "1295 BC", "end": "1187 BC" },
    { "title": "Twentieth Dynasty", "start": "1186 BC", "end": "1070 BC" }
  ]
}
```

Opening the era then shows its parts. They are only used when every event in the era is in one of them. Where eras overlap, groups follow the one that starts first.

A short era gets more room than it would to scale while the timeline is zoomed out, so that its card fits. The overview strip is always to scale.

### Shortening empty time

Time is drawn to scale, so a long time with no events can squash everything else. A gap draws the time between two dates as a short break in the line:

```json
{ "gaps": [{ "start": "2 TA", "end": "861 TA" }] }
```

Events on either side of a break get separate cards when there is room to move one along a little.

The two dates stay outside the gap, so it can go from one event to the next. No event can be inside it, but eras and spans can cross it. Gaps can't overlap. Zooming in doesn't make a gap longer.

### Tags and groups

Tags in a group answer the same question, such as which theatre of a war an event was in. Splitting by a group gives each of its tags a track. An event with two of the tags is in both tracks, and events with none of them are in a track called "Other".

Filtering looks at each group on its own. An event needs a tag that is shown in every group, so hiding "Pacific" hides an event tagged "Pacific" and "Battle", even while battles are shown. A group with everything switched off is ignored once something is picked in another group, so clearing every tag and then ticking one shows all the events with that tag.

### The opening view

Every field in `view` is optional:

| Field          | What it is                                                             |
| -------------- | ---------------------------------------------------------------------- |
| `start`, `end` | The dates to show first. Give both. Without them, everything is shown. |
| `splitBy`      | The id of a tag group to split into tracks.                            |
| `tags`         | A list of tag ids. Only events with these tags are shown.              |
| `hide`         | What to leave out: any of `"eras"`, `"spans"` and `"overview"`.        |

People can change all of these from the view options, unless the app turns that control off.

## Colours and icons

A colour is any CSS colour, such as `"#3f8f5f"` or `"teal"`. An icon is an emoji, a few letters, or the address of an image. Screen readers skip icons, so don't put anything in one that the title and tags don't say.

These are suggestions. If the app's [theme](themes.md) sets the same thing, the theme wins.

## Formatting

A `description` can have paragraphs with a blank line between them, lists where every line starts with `- `, `**bold**`, `*italic*` and `[links](https://example.com)`. Anything else is shown as it is written, including HTML.

Links to web pages open in a new tab, with a small arrow to show it. Email addresses open the mail app.

## Custom calendars

A calendar is a list of epochs, each with its own count of years:

```json
{
  "calendar": {
    "epochs": [
      { "id": "BBY", "countsDown": true },
      { "id": "ABY", "firstYear": 0 }
    ]
  }
}
```

Dates then need an epoch, such as `19 BBY`. If there is only one epoch, it can be left out.

| Epoch field   | What it is                                                                          |
| ------------- | ----------------------------------------------------------------------------------- |
| `id`          | A single word, written before or after the year.                                    |
| `name`        | The full name. If it is a single word, dates can use it too.                        |
| `years`       | How many years it lasts. Needed unless it counts down or is the last one.           |
| `countsDown`  | Counts down to the next epoch, as BC does. Only for the first epoch.                |
| `firstYear`   | The number of the first year, or of the last one when counting down. Defaults to 1. |
| `daysPerYear` | Gives this epoch its own year length, and no months.                                |

A calendar can also set `months`, `daysPerYear` (when there are no months, 365 by default), `hoursPerDay` and `minutesPerHour`. Every year has the same length, so custom calendars have no leap years yet.

Each month is `{ "name", "short", "days" }`, and dates use its number. Set `"intercalary": true` on days that belong to no month and give them an `id`, such as `{ "id": "midyear", "name": "Mid-year's Day", "days": 1, "intercalary": true }`. That day is written `3018-midyear TA`.

`apps/demo/src/data/middle-earth.json` is a full example.
