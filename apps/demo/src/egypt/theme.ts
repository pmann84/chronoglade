import type { Theme } from 'chronoglade-react';
import '@fontsource/tenor-sans/latin-400.css';
import '@fontsource-variable/figtree/wght.css';
import ankh from './ankh.svg';
import cat from './cat.svg';
import club from './club.svg';
import cobra from './cobra.svg';
import crown from './crown.svg';
import eye from './eye.svg';
import falcon from './falcon.svg';
import fish from './fish.svg';
import grain from './grain.webp';
import horse from './horse.svg';
import owl from './owl.svg';
import pyramid from './pyramid.svg';
import reed from './reed.svg';
import scarab from './scarab.svg';
import scribe from './scribe.svg';
import sun from './sun.svg';
import temple from './temple.svg';
import town from './town.svg';
import wings from './wings.svg';

const RED = '#b4472d';
const TURQUOISE = '#1f7f7a';
const LAPIS = '#2b558c';
const GOLD = '#8f5f0c';

/** Painted sandstone. The Nile is the line, and the symbols are hieroglyphs from Noto Sans. */
export const egypt: Theme = {
  background: `url("${grain}"), radial-gradient(120% 70% at 15% 0, #f4e5c4, transparent 70%), linear-gradient(165deg, #ead6ae, #d8bc8a 60%, #cba972)`,
  colors: {
    background: '#e6d0a4',
    surface: '#fcf3dd',
    text: '#2d2010',
    muted: '#4e391b',
    line: '#7a5626',
    accent: '#15605c',
    match: '#a5301a',
    eras: ['#8a6735', '#e6d0a4'],
  },
  fonts: {
    body: "'Figtree Variable', system-ui, sans-serif",
    title: "'Tenor Sans', Georgia, serif",
    titleWeight: 400,
  },
  line: {
    width: 6,
    color: TURQUOISE,
    edge: '#fff3d2',
    wave: { size: 4.5, length: 360 },
  },
  dots: 'ring',
  groups: 'plain',
  heading: { image: wings },
  overview: 'area',
  cards: { width: 224, corners: 16 },
  buttons: { floating: true, background: '#2d2010', text: '#f8e9c8' },
  tags: {
    rulers: { color: LAPIS, icon: crown },
    building: { color: GOLD, icon: temple },
    war: { color: RED, icon: club },
    writing: { color: LAPIS, icon: reed },
    belief: { color: TURQUOISE, icon: eye },
  },
  events: { akhenaten: { image: sun } },
  eras: {
    predynastic: { color: TURQUOISE, icon: fish },
    'early-dynastic': { color: RED, icon: falcon },
    'old-kingdom': { color: GOLD, icon: pyramid },
    'first-intermediate': { color: LAPIS, icon: town },
    'middle-kingdom': { color: TURQUOISE, icon: ankh },
    'second-intermediate': { color: RED, icon: horse },
    'new-kingdom': { color: GOLD, icon: scarab },
    'third-intermediate': { color: LAPIS, icon: cat },
    'late-period': { color: TURQUOISE, icon: owl },
    ptolemaic: { color: RED, icon: cobra },
    roman: { color: GOLD, icon: scribe },
  },
};
