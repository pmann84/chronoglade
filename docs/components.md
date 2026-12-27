# Custom components

You can replace four parts of a timeline with your own. The timeline still decides where they go, how big they are and which events merge.

| Name         | What it replaces                    | Props                                                                  |
| ------------ | ----------------------------------- | ---------------------------------------------------------------------- |
| `card`       | The card for one event              | `event`, `color`, `icon`, `selected`, `match`                          |
| `mergedCard` | The card for several merged events  | `events`, `title`, `main`, `dateLabel`, `color`, `selected`, `matches` |
| `era`        | The band behind an era              | `era`, `color`                                                         |
| `details`    | The details, under an event's title | `event`, `color`, `icon`, `tags`                                       |

- `match` says whether the event matches the search, and `matches` says how many do. Both are `null` when nobody is searching.
- `color` and `icon` come from the theme or the data. They are `null` if neither has one.
- `event.definition` is the event as you wrote it, so `event.definition.data` holds any extra fields of your own.

## In React

```tsx
import { Timeline, type CardProps } from 'chronoglade-react';

function Card({ event, selected }: CardProps) {
  return <div className={selected ? 'card selected' : 'card'}>{event.title}</div>;
}

const components = { card: Card };

<Timeline data={data} components={components} />;
```

Define components outside the one that shows the timeline. A component made again on every render replaces every card each time. They can use context from around the timeline.

## Without React

Write a function that fills an element. It is called again with the same element when its props change. It can return a function to clean up, which is called before the next call and when the element goes away.

```js
createTimeline(element, {
  data,
  components: {
    card(element, { event, selected }) {
      element.textContent = event.title;
      element.classList.toggle('my-selected', selected);
    },
  },
});
```

## Good to know

- Your component gets an empty box with no border or background. Fill its whole height, and show in some way when it is selected or matches a search. The outline for keyboard focus is still drawn for you.
- Cards can be lower than usual when there is little room, such as on a phone on its side. To show less there, use a container query on `cg-card`, such as `@container cg-card (max-height: 52px)`.
- On a thin timeline that runs down the page, such as on a phone, there is one column of cards. They fill its width, up to 420 pixels.
- To change how big cards are, use `cards` in the [theme](themes.md).
- Theme colours are available as CSS variables, such as `var(--cg-surface)`, `var(--cg-accent)` and `var(--cg-match)`.
- A card is inside a button, so don't put links or buttons in it. Put those in `details`.
- Screen readers get the title, date and place in the order, whatever the card shows. For the built-in cards they get the third line too. Era bands are hidden from them.
- The list for screen readers doesn't use your components. Put anything that people need to know in the event's own `summary` or `description`.
