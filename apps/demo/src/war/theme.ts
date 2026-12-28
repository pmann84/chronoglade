import type { Theme } from 'chronoglade-react';
import '@fontsource/barlow/latin-400.css';
import '@fontsource/barlow/latin-600.css';
import '@fontsource/barlow-condensed/latin-600.css';
import '@fontsource/courier-prime/latin-400.css';
import '@fontsource/saira-stencil-one/latin-400.css';
import air from './air.svg';
import civilians from './civilians.svg';
import land from './land.svg';
import map from './map.svg';
import politics from './politics.svg';
import sea from './sea.svg';

const INK = '#1e2620';
const RED = '#a62c1e';

/** A map on the wall of a war room, with a red thread and pins. The map is of nowhere real. */
export const war: Theme = {
  background: `url("${map}"), linear-gradient(165deg, #d5dac6, #c5ccb4 60%, #b9c1a7)`,
  colors: {
    background: '#c9d0b9',
    surface: '#f6f3e6',
    text: INK,
    muted: '#434d41',
    line: '#4a5648',
    accent: RED,
    match: '#b3261e',
    overview: '#4a5648',
    eras: ['#5d6b58', RED, '#8c5f0c', '#2a6a55'],
  },
  fonts: {
    body: "'Barlow', system-ui, sans-serif",
    title: "'Barlow Condensed', 'Arial Narrow', sans-serif",
    titleWeight: 600,
    heading: "'Saira Stencil One', 'Barlow Condensed', sans-serif",
    dates: "'Courier Prime', 'Courier New', monospace",
  },
  line: { width: 2, color: RED },
  dots: 'pin',
  groups: 'plain',
  cards: { width: 190, height: 68, gap: 8, corners: 3, color: 'top' },
  buttons: { corners: 5, floating: true, background: INK, text: '#eef0e2' },
  tags: {
    land: { icon: land },
    sea: { icon: sea },
    air: { icon: air },
    politics: { icon: politics },
    civilians: { icon: civilians },
  },
};
