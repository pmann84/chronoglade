import type { Theme } from 'chronoglade-react';
import '@fontsource/uncial-antiqua/latin-400.css';
import '@fontsource-variable/alegreya/wght.css';
import '@fontsource-variable/alegreya/wght-italic.css';
import grain from '../egypt/grain.webp';
import fire from './fire.svg';
import forest from './forest.svg';
import island from './island.svg';
import mountains from './mountains.svg';
import parchment from './parchment.webp';
import range from './range.svg';
import ring from './ring.svg';
import ship from './ship.svg';
import stars from './stars.svg';
import dwarves from './tag-dwarves.svg';
import elves from './tag-elves.svg';
import hobbits from './tag-hobbits.svg';
import men from './tag-men.svg';
import oneRing from './tag-ring.svg';
import sauron from './tag-sauron.svg';
import valar from './tag-valar.svg';
import war from './tag-war.svg';
import towers from './towers.svg';
import trees from './trees.svg';

const INK = '#2a1c10';
const RUST = '#8a3214';

/** A map drawn in ink on old parchment. The line is a road. */
export const middleEarth: Theme = {
  background: `url("${grain}"), url("${parchment}"), radial-gradient(110% 80% at 50% 45%, transparent 55%, #8a5a1e44), linear-gradient(160deg, #ecdab0, #e2c98f 55%, #dabf82)`,
  colors: {
    background: '#e4cd98',
    surface: '#f4e6c1',
    text: INK,
    muted: '#4f3517',
    line: INK,
    accent: RUST,
    match: '#a3170f',
    eras: ['#7a5a2a', '#e4cd98'],
  },
  fonts: {
    body: "'Alegreya Variable', Georgia, serif",
    title: "'Uncial Antiqua', Georgia, serif",
    titleWeight: 400,
  },
  line: {
    width: 5,
    color: '#ecd9a8',
    edge: INK,
    stripe: { color: RUST, width: 1.6, dash: 7, gap: 6 },
  },
  dots: 'diamond',
  frame: 'double',
  groups: 'plain',
  heading: { image: range },
  overview: 'area',
  cards: { width: 230, height: 70, corners: 2 },
  buttons: { corners: 3, floating: true, background: '#f1e1b8', text: INK },
  // The colours of old inks and dyes.
  tags: {
    valar: { color: '#6a4a72', icon: valar },
    elves: { color: '#4c6b38', icon: elves },
    men: { color: '#34566e', icon: men },
    dwarves: { color: '#8a5424', icon: dwarves },
    hobbits: { color: '#80681a', icon: hobbits },
    sauron: { color: RUST, icon: sauron },
    ring: { color: '#a3700f', icon: oneRing },
    war: { color: '#5c5648', icon: war },
  },
  events: {
    'music-of-the-ainur': { image: stars },
    'two-trees': { image: trees },
    'war-of-wrath': { image: mountains },
    numenor: { image: island },
    'one-ring': { image: ring },
    'downfall-of-numenor': { image: island },
    'arnor-and-gondor': { image: towers },
    'ring-found': { image: ring },
    'quest-of-erebor': { image: mountains },
    lorien: { image: forest },
    'pelennor-fields': { image: towers },
    'ring-destroyed': { image: fire },
    'grey-havens': { image: ship },
  },
  eras: {
    'years-of-the-trees': { color: RUST, image: trees },
    'first-age': { color: RUST, image: mountains },
    'second-age': { color: RUST, image: island },
    'third-age': { color: RUST, image: fire },
    'fourth-age': { color: RUST, image: ship },
  },
};
