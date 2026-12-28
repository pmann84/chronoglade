# Themes

A theme is a JSON object that says how a timeline looks. It is separate from the timeline's data, so one theme can serve many timelines and one timeline can have several looks.

```js
createTimeline(element, { data, theme });
timeline.update({ theme: another });
```

In React, pass it as the `theme` prop. Everything is optional, and whatever is left out comes from the default theme.

```json
{
  "dark": true,
  "colors": { "background": "#0f1620", "surface": "#1a2431", "text": "#e8eef5" },
  "fonts": { "body": "Inter, sans-serif", "title": "Georgia, serif" },
  "cards": { "width": 200, "corners": 12 },
  "tags": { "pacific": { "color": "teal", "icon": "🌊" } }
}
```

| Field                | What it is                                                                                                                                                                     |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `colors.background`  | Behind the timeline.                                                                                                                                                           |
| `colors.surface`     | Behind cards, panels and buttons.                                                                                                                                              |
| `colors.text`        | Most text.                                                                                                                                                                     |
| `colors.muted`       | Dates and other quieter text.                                                                                                                                                  |
| `colors.line`        | Lines and borders.                                                                                                                                                             |
| `colors.accent`      | Dots, bars, and whatever is selected or in focus.                                                                                                                              |
| `colors.match`       | Whatever a search has found.                                                                                                                                                   |
| `colors.overview`    | The marks in the strip that shows the whole timeline. The same as the accent colour if it is left out.                                                                         |
| `colors.eras`        | A list of colours, taken in turn by eras that don't have their own.                                                                                                            |
| `background`         | Goes over the background colour: anything CSS allows as a `background-image`, such as a gradient or `url(stone.png)`, or several with commas between them.                     |
| `line.width`         | From 1 to 16 pixels. The default is 2.                                                                                                                                         |
| `line.color`         | The line that the events are on, if it differs from the other lines.                                                                                                           |
| `line.edge`          | The colour of a thin edge along both sides of the line.                                                                                                                        |
| `line.wave`          | Bends the line from side to side: `size` pixels each way (up to 12), once every `length` pixels (from 80 to 2000).                                                             |
| `line.stripe`        | Dashes along the middle of the line: a `color`, a `width` (default 1), and a `dash` and `gap` in pixels (7 and 6).                                                             |
| `dots`               | `"solid"` gives every event a dot. `"ring"`, `"diamond"` and `"pin"` give each card one of those.                                                                              |
| `frame`              | `"double"` adds a second line inside the edge of the panels and of the floating bar.                                                                                           |
| `heading.image`      | An image to go with the name of an era that is open. The name then gets a bigger heading.                                                                                      |
| `groups`             | `"plain"` puts whole eras straight on the background instead of on cards, when time runs down the page.                                                                        |
| `overview`           | `"bars"` has a bar for each date. `"area"` is one filled shape.                                                                                                                |
| `dark`               | Set it to `true` for a dark theme, so that the browser's own lists and scroll bars match.                                                                                      |
| `fonts.body`         | A CSS font family. Your page has to load any web fonts.                                                                                                                        |
| `fonts.title`        | The font for titles. The same as `body` if it is left out.                                                                                                                     |
| `fonts.titleWeight`  | How bold titles are, for a font that isn’t made in bold.                                                                                                                       |
| `fonts.heading`      | For the biggest names: a whole era, an open one, and the title in the details. The same as `title` if it is left out.                                                          |
| `fonts.dates`        | For dates. The same as `body` if it is left out.                                                                                                                               |
| `cards.width`        | From 80 to 400 pixels. The default is 200. On a phone with time running down the page, cards fill the width.                                                                   |
| `cards.height`       | From 44 to 200 pixels. The default is 66.                                                                                                                                      |
| `cards.gap`          | The least space between cards, from 2 to 60 pixels.                                                                                                                            |
| `cards.corners`      | How round cards are, from 0 to 40 pixels. The default is 14.                                                                                                                   |
| `cards.color`        | Where a card has its event's colour: in a bar at the `"side"`, or along the `"top"`.                                                                                           |
| `buttons.corners`    | How round buttons and fields are, from 0 to 40 pixels. The default is 22, which rounds them fully.                                                                             |
| `buttons.floating`   | Set it to `true` to put the main buttons on a bar of their own, with space around it.                                                                                          |
| `buttons.background` | The colour of that bar.                                                                                                                                                        |
| `buttons.text`       | The text and icons on that bar.                                                                                                                                                |
| `tags`               | A `color` and an `icon` for each tag, by tag id.                                                                                                                               |
| `events`             | A `color`, an `icon` and an `image` for each event, by event id. The image goes on the card instead of the event's first photo, and in the details if the event has no photos. |
| `eras`               | A `color`, an `icon` and an `image` for each era, by era id. The icon goes on the card for the whole era, or the image, which can be wider.                                    |

Colours and icons work as they do in [the data](data-format.md#colours-and-icons), and the theme wins where both set the same thing. An event's own colour still comes before its tags' colours. A colour that the browser doesn't understand is ignored.

## Your own artwork

The library has no artwork of its own. Everything with a picture takes the address of an image, so the resources stay in your app. `icon` can be a character, or an address like `/icons/crown.svg`. The [Egypt theme](../apps/demo/src/egypt/theme.ts) and the [Middle-earth theme](../apps/demo/src/middle-earth/theme.ts) in the demo use most of the fields above.

## Readable colours

The default theme's colours meet the contrast rules in WCAG 2.2 AA. [Accessibility](accessibility.md) says what to aim for with your own.
