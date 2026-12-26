# Chronoglade for React

A React component for [Chronoglade](https://github.com/pmann84/chronoglade#readme), a timeline that works at any scale, for real or fictional history. It needs React 19 or later.

**[Try the demo](https://pmann84.github.io/chronoglade/)**

```tsx
import { Timeline } from 'chronoglade-react';

const data = {
  title: 'World War 2',
  events: [
    { title: 'Germany invades Poland', date: '1939-09-01' },
    { title: 'D-Day', date: '1944-06-06' },
  ],
};

export function History() {
  return (
    <div style={{ height: 500 }}>
      <Timeline data={data} />
    </div>
  );
}
```

The timeline fills its parent, so give the parent a height. Keep `data` outside the component, or in state, because a new object is read from scratch.

The [documentation](https://github.com/pmann84/chronoglade#readme) covers the data format, themes, custom components and accessibility.
