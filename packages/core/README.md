# Chronoglade

A timeline component for the web that works at any scale, from a few minutes to thousands of years, and for real or fictional history. It is plain JavaScript with types, and has no dependencies.

**[Try the demo](https://pmann84.github.io/chronoglade/)**

```js
import { createTimeline } from 'chronoglade';

const timeline = createTimeline(document.getElementById('timeline'), {
  data: {
    title: 'World War 2',
    events: [
      { title: 'Germany invades Poland', date: '1939-09-01' },
      { title: 'D-Day', date: '1944-06-06' },
    ],
  },
});
```

The timeline fills its container, so give the container a height.

For React, use `chronoglade-react`. The [documentation](https://github.com/pmann84/chronoglade#readme) covers the data format, themes, custom components and accessibility.
