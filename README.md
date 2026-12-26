# Chronoglade

A timeline component for the web that works at any scale, from a few minutes to thousands of years, and for real or fictional history. You describe a timeline in JSON and Chronoglade displays it.

**[Try the demo](https://pmann84.github.io/chronoglade/)**

Chronoglade is at an early stage and isn't on npm yet. So far you can:

- pan and zoom, left to right or top to bottom, with a mouse, a keyboard or touch
- open merged cards, which stand in for events that would overlap
- show spans, eras, imprecise dates and events with no date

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
