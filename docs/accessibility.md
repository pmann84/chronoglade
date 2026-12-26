# Accessibility

Chronoglade aims for WCAG 2.2 level AA. This page says what it does for you, and what is up to your app.

## What the library does

- Everything works with a keyboard alone. The arrow keys move between events, Enter opens one, plus and minus zoom, Home and End go to either end, `/` searches and Escape goes back.
- Everything works with single taps or clicks. Tapping the overview strip moves the view, and the zoom buttons change how much it shows, so nobody has to drag or pinch.
- Screen readers hear each event's title, date and place in the order, and what changes after a search, a filter or a zoom.
- Anyone can switch to a plain list of every event, with a heading for each era. It leaves out the theme and follows the person's own light or dark setting.
- Colour is never the only sign of a tag, a search match or a selected event.
- The view jumps instead of gliding for people who ask their system for less motion, and lines and dots stay visible in high contrast mode.

## What is up to you

- **Colours.** In a [theme](themes.md), give `text`, `muted`, `accent` and `match` a contrast of at least 4.5 to 1, and `line` at least 3 to 1, against `background`, `surface` and the era bands.
- **Tags.** Give them icons as well as colours if people need to tell them apart on the cards. The details panel always names them.
- **Images.** Write an `alt` for each one that says what it shows.
- **Your own components.** Keep the event's title on your cards, in the same words, so that people who control their computer by voice can say it. Show selection and search matches with more than colour.
- **Controls you turn off.** Without the overview strip, moving along the timeline needs a drag, a wheel or a keyboard, so add buttons of your own. Without the `reading` control, offer the list another way.
- **Keyboard.** Leave `input.keyboard` on unless your app has its own way to reach every event.
