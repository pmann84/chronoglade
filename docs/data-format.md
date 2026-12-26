# The data format

A timeline is a JSON object with a title and a list of events. Each event needs a title and a date.

```json
{
  "title": "World War 2",
  "events": [{ "title": "D-Day", "date": "1944-06-06" }]
}
```

If something is wrong, Chronoglade throws a `TimelineDataError` that lists every problem and where it is, such as `events[3].date`. Fields it doesn't know are listed in `warnings` on the parsed data.

Some fields are checked but have no effect yet. They are marked "not drawn yet" or "not used yet" below.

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

| Field           | What it is                                                                                                                                                                                     |
| --------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `title`         | Required.                                                                                                                                                                                      |
| `date`          | Required, unless there is a `position`.                                                                                                                                                        |
| `position`      | For events outside counted time: `"start"`, `"end"`, `{ "before": id }` or `{ "after": id }`, where the id is an event's or an era's. These are evenly spaced in a dashed stretch of the line. |
| `end`           | Makes the event a span, drawn as a bar.                                                                                                                                                        |
| `id`            | A name for this event that nothing else uses.                                                                                                                                                  |
| `summary`       | A sentence or two.                                                                                                                                                                             |
| `description`   | The full text. Not drawn yet.                                                                                                                                                                  |
| `images`        | A list of `{ "src", "alt" }`. Not drawn yet.                                                                                                                                                   |
| `links`         | A list of `{ "url", "label" }`. Not drawn yet.                                                                                                                                                 |
| `tags`          | A list of tag ids. Not used yet.                                                                                                                                                               |
| `importance`    | A number. When there isn't room for every card, higher ones keep their own and lower ones merge. Defaults to 0.                                                                                |
| `color`, `icon` | Suggestions that a theme can override. Not used yet.                                                                                                                                           |
| `data`          | Anything your own components need. It is passed through untouched.                                                                                                                             |

## The rest of the timeline

| Field       | What it is                                                                                        |
| ----------- | ------------------------------------------------------------------------------------------------- |
| `view`      | What to show first, as `{ "start", "end" }`. Without it, everything is shown.                     |
| `calendar`  | A custom calendar, described below.                                                               |
| `eras`      | Named periods, drawn as bands behind the events, as `{ "title", "start", "end", "id", "color" }`. |
| `tags`      | Details of each tag, as `{ "id", "label", "group", "color", "icon" }`. Not used yet.              |
| `tagGroups` | Groups of tags, as `{ "id", "label" }`. Not used yet.                                             |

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
