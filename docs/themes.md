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

| Field               | What it is                                                                                                   |
| ------------------- | ------------------------------------------------------------------------------------------------------------ |
| `colors.background` | Behind the timeline.                                                                                         |
| `colors.surface`    | Behind cards, panels and buttons.                                                                            |
| `colors.text`       | Most text.                                                                                                   |
| `colors.muted`      | Dates and other quieter text.                                                                                |
| `colors.line`       | Lines and borders.                                                                                           |
| `colors.accent`     | Dots, bars, and whatever is selected or in focus.                                                            |
| `colors.match`      | Whatever a search has found.                                                                                 |
| `colors.eras`       | A list of colours, taken in turn by eras that don't have their own.                                          |
| `dark`              | Set it to `true` for a dark theme, so that the browser's own lists and scroll bars match.                    |
| `fonts.body`        | A CSS font family. Your page has to load any web fonts.                                                      |
| `fonts.title`       | The font for titles. The same as `body` if it is left out.                                                   |
| `cards.width`       | From 80 to 400 pixels. The default is 200. On a phone with time running down the page, cards fill the width. |
| `cards.height`      | From 44 to 200 pixels. The default is 66.                                                                    |
| `cards.gap`         | The least space between cards, from 2 to 60 pixels.                                                          |
| `cards.corners`     | How round cards are, from 0 to 40 pixels. The default is 14.                                                 |
| `buttons.corners`   | How round buttons and fields are, from 0 to 40 pixels. The default is 22, which rounds them fully.           |
| `tags`              | A `color` and an `icon` for each tag, by tag id.                                                             |
| `events`            | A `color` and an `icon` for each event, by event id.                                                         |
| `eras`              | A `color` for each era, by era id.                                                                           |

Colours and icons work as they do in [the data](data-format.md#colours-and-icons), and the theme wins where both set the same thing. An event's own colour still comes before its tags' colours. A colour that the browser doesn't understand is ignored.

## Readable colours

The default theme's colours meet the contrast rules in WCAG 2.2 AA. [Accessibility](accessibility.md) says what to aim for with your own.
