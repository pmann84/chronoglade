# Chronoglade

A timeline component for the web that works at any scale, from a few minutes to thousands of years, and for real or fictional history. You describe a timeline in JSON and Chronoglade displays it.

**[Try the demo](https://pmann84.github.io/chronoglade/)**

Chronoglade is at an early stage and isn't on npm yet. So far you can:

- pan and zoom, left to right or top to bottom, with a mouse, a keyboard or touch
- see the most important events first, with more appearing as you zoom in
- or group events by era, and open a group to zoom in on it
- show spans, eras, imprecise dates and events with no date
- shorten long times when nothing happens, with a break in the line
- see the whole timeline in an overview strip, and drag its window to move or its ends to zoom
- search, filter by tag, and split the timeline into tracks
- read about an event in a details panel
- look the way you want, with a theme in its own JSON
- turn the timeline into a plain list that a screen reader can go through

## Using it

In React:

```tsx
import { Timeline } from 'chronoglade-react';

const data = {
  title: 'World War 2',
  events: [
    { title: 'Germany invades Poland', date: '1939-09-01' },
    { title: 'D-Day', date: '1944-06-06' },
  ],
};

<div style={{ height: 500 }}>
  <Timeline data={data} direction="horizontal" onEventOpen={(event) => console.log(event.title)} />
</div>;
```

Without a framework:

```js
import { createTimeline } from 'chronoglade';

const timeline = createTimeline(document.getElementById('timeline'), { data });
timeline.showRange('1944', '1945');
```

Every built-in control can be turned off, and everything they do can be done from code, so an app can have its own:

```js
const timeline = createTimeline(element, {
  data,
  controls: { search: false, details: false },
  onEventOpen: (event) => showMyOwnPanel(event),
  onStateChange: (state) => console.log(state.matches, state.tags),
});
timeline.search('normandy');
timeline.nextMatch();
timeline.showTags(['pacific']);
timeline.splitInto('theatre');
timeline.show('eras', false);
```

The controls are `zoom`, `display`, `search`, `options`, `tracks`, `overview`, `details` and `reading`. In React, use a `ref` to reach the same commands.

`display` says how events come together when they don't all fit. With `groups`, the default, they follow the eras in the data. With `events`, the most important ones that fit get a card each, whatever era they are in. Either way, every card covers its own stretch of the line, leads with the event that matters most there, and says how many more there are and when. Tapping that zooms in on them, and Back returns.

People can switch between the two with the "Periods" and "Events" buttons above the timeline, which are there when the data has eras. To put the switch somewhere else in your app, turn off `controls.display`, call `timeline.setDisplay('events')` from your own buttons, and use `onStateChange` to see which one is on. Searching or filtering switches to `events` until it is cleared. Set `eventsOnSearch: false` to stop that.

`details` says where an event opens. A `panel`, the default, slides over the timeline: at the side, or from the bottom on a phone. A `pane` always stays beside the timeline, and a `dialog` opens in front of it. `detailsWidth` sets how wide they are. To show events some other way, turn off `controls.details` and use `onEventOpen`.

When time runs down the page, cards go on both sides of the line where there is room. `cards: 'one-side'` puts them all in one wide column after it, with the dates before it.

`splitBy` gives each tag of a group a track of its own, and `trackNames: 'beside'` puts the names of the tracks in a column when time runs from left to right. `quickFilter` takes the id of a tag group too, and adds a row of buttons that each show the events with one tag. There is no room for the row on a phone held sideways, where the tags are still in the view options.

One layout rarely suits both a phone and a computer, so `layouts` can list several. The timeline uses the first one that fits its own size, and switches when that changes, without losing its place or the open event:

```js
createTimeline(element, {
  data,
  layouts: [
    { when: { maxWidth: 599 }, direction: 'vertical' },
    { when: { shape: 'tall' }, direction: 'vertical', details: 'pane' },
    { direction: 'horizontal', details: 'pane', detailsWidth: 400 },
  ],
});
```

A layout can also have its own `cards`, `splitBy`, `trackNames` and `display`. Once someone picks the tracks or the display for themselves, a change of layout leaves that alone.

`when` can have `minWidth`, `maxWidth`, `minHeight`, `maxHeight` and `shape` (`tall` or `wide`). A pane needs a timeline at least 600 pixels wide and 340 high. With less, a panel takes its place.

Pass a `theme` to change the colours, fonts, icons and cards. [Themes](docs/themes.md) lists everything it can hold.

For a timeline partway down a longer page, set `embedded`. Scrolling then moves the page, and zooming with the wheel needs Ctrl (Cmd on a Mac). On a touchscreen, swiping across the timeline scrolls the page, swiping along it moves the timeline, and pinching zooms. Embedded timelines work best left to right, because pages scroll up and down.

`input` turns off ways of moving around: `drag`, `pinch`, `wheel` and `keyboard`. Some people can only use a keyboard, so leave that on unless you have another way.

You can also draw the cards, era bands and details yourself, with your own React components or plain functions. See [Custom components](docs/components.md).

Anyone can swap the timeline for a list, with a heading for each era and everything about each event. The list ignores the theme, and follows the person's own light or dark setting instead. The switch is the first thing the keyboard reaches in the timeline, and the view options have one too. Set `reading` to start with the list. `onStateChange` says when someone switches, so an app can remember it. [Accessibility](docs/accessibility.md) covers what the library does and what is up to your app.

The timeline fills its container, so give the container a height. [The data format](docs/data-format.md) explains everything the JSON can hold.

## Working on it

You need Node.js 22.12 or later.

```sh
npm install
npm run dev
```

| Command             | What it does                                                                |
| ------------------- | --------------------------------------------------------------------------- |
| `npm run dev`       | Runs the demo app. Run `npm run build:packages` to pick up library changes. |
| `npm test`          | Runs the unit tests.                                                        |
| `npm run test:e2e`  | Runs the browser tests. Run `npx playwright install chromium` once first.   |
| `npm run typecheck` | Checks the types.                                                           |
| `npm run lint`      | Checks code style. `npm run format` fixes the formatting.                   |

The code is in three parts:

- `packages/core` is the library, in plain TypeScript with no dependencies.
- `packages/react` is the React wrapper.
- `apps/demo` is the demo app, published to GitHub Pages when `main` changes.

## Licence

MIT
