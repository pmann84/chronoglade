const CSS = `
.chronoglade {
  --cg-background: #fbfcfa;
  --cg-surface: #ffffff;
  --cg-text: #1d2a22;
  --cg-muted: #55635a;
  --cg-line: #75857b;
  --cg-accent: #2f6b46;
  --cg-match: #a8540a;
  --cg-font: system-ui, sans-serif;
  --cg-corners: 14px;
  --cg-button-corners: 22px;
  /* For edges that only separate things. */
  --cg-hairline: color-mix(in srgb, var(--cg-line) 35%, transparent);
  --cg-shadow: 0 1px 2px rgb(0 0 0 / 0.08), 0 3px 10px rgb(0 0 0 / 0.07);
  position: relative;
  display: flex;
  flex-direction: column;
  box-sizing: border-box;
  width: 100%;
  height: 100%;
  min-height: 180px;
  overflow: clip;
  /* Keeps the cards from covering menus that the page opens over the timeline. */
  isolation: isolate;
  background: var(--cg-image, none) var(--cg-background);
  color: var(--cg-text);
  font: 14px/1.3 var(--cg-font);
}
.chronoglade *, .chronoglade *::before { box-sizing: border-box; }
.cg-body { display: flex; flex: 1; flex-direction: column; min-height: 0; }
.chronoglade[data-direction='vertical'] .cg-body { flex-direction: row; }
/* A layer of its own, so that a picture behind it isn't drawn again whenever something moves. */
.cg-textured .cg-body { will-change: transform; }
.cg-main { position: relative; display: flex; flex: 1; flex-direction: column; min-width: 0; min-height: 0; }
.cg-stage {
  position: relative;
  flex: 1;
  min-height: 0;
  overflow: clip;
  user-select: none;
  -webkit-user-select: none;
  cursor: grab;
}
.cg-stage.cg-dragging { cursor: grabbing; }
.cg-stage:focus-visible { outline: 3px solid var(--cg-accent); outline-offset: -3px; }
.cg-line { position: absolute; background: var(--cg-line-color, var(--cg-line)); box-shadow: 0 0 0 1px var(--cg-line-edge, transparent); }
.cg-line.cg-curved { background: none; box-shadow: none; }
.cg-line svg { display: block; width: 100%; height: 100%; overflow: visible; fill: none; stroke: var(--cg-line-color, var(--cg-line)); }
.cg-line .cg-edge { stroke: var(--cg-line-edge, transparent); }
/* The class makes it win over the line's own colour. */
.cg-line svg .cg-stripe { stroke: var(--cg-stripe, var(--cg-background)); }
/* Over a picture, a patch of plain colour behind the text would show. */
.cg-textured :is(.cg-tick, .cg-stretch) span { background: none; }
.cg-tick { position: absolute; z-index: 1; top: 0; left: 0; color: var(--cg-muted); font-size: 12px; white-space: nowrap; }
.cg-tick::before { content: ''; position: absolute; background: var(--cg-line); }
.cg-tick span, .cg-stretch span { padding: 1px 5px; border-radius: 99px; background: var(--cg-background); }
.cg-tick span { position: absolute; }
.cg-tick.cg-major { color: var(--cg-text); font-weight: 600; }
.cg-era {
  --cg-era-tint: var(--cg-accent);
  position: absolute;
  background: color-mix(in srgb, var(--cg-era, var(--cg-era-tint)) 13%, transparent);
}
.cg-era[data-tint='1'] { --cg-era-tint: #a8792c; }
.cg-era:not(.cg-custom)::before { content: ''; position: absolute; background: color-mix(in srgb, var(--cg-era, var(--cg-era-tint)) 22%, transparent); }
[data-direction='horizontal'] .cg-era::before { top: var(--cg-row); right: 0; left: 0; height: 22px; }
[data-direction='vertical'] .cg-era::before { top: 0; bottom: 0; left: var(--cg-row); width: 22px; }
.cg-era span {
  position: absolute;
  padding: 0 8px;
  overflow: hidden;
  font-size: 12px;
  font-weight: 600;
  line-height: 22px;
  text-overflow: ellipsis;
  white-space: nowrap;
}
[data-direction='vertical'] .cg-era span { padding: 3px 0; font-size: 11px; writing-mode: vertical-rl; }
.cg-stretch { position: absolute; background: var(--cg-background); }
.cg-stretch::before { content: ''; position: absolute; border: 0 dashed var(--cg-line); }
[data-direction='horizontal'] .cg-stretch { border-inline: 2px solid var(--cg-line); }
[data-direction='horizontal'] .cg-stretch::before { inset: 6px 4px auto; border-top-width: 2px; }
[data-direction='vertical'] .cg-stretch { border-block: 2px solid var(--cg-line); }
[data-direction='vertical'] .cg-stretch::before { inset: 4px auto 4px 6px; border-left-width: 2px; }
.cg-stretch span { position: absolute; z-index: 1; color: var(--cg-muted); font-size: 12px; font-style: italic; }
[data-direction='horizontal'] .cg-stretch span { left: 50%; top: 0; }
[data-direction='vertical'] .cg-stretch span { left: 0; top: 50%; }
/* Two strokes with a hole between them, across the line. */
.cg-break { position: absolute; background: var(--cg-background); border: 0 solid var(--cg-line); }
[data-direction='horizontal'] .cg-break { border-inline-width: 2px; transform: skewX(-20deg); }
[data-direction='vertical'] .cg-break { border-block-width: 2px; transform: skewY(-20deg); }
.cg-tracks { position: absolute; overflow: clip; }
.cg-track { position: absolute; border: 0 solid var(--cg-line); }
.cg-track::before { content: ''; position: absolute; background: var(--cg-color, var(--cg-line)); }
.cg-track span {
  position: absolute;
  z-index: 2;
  overflow: hidden;
  padding: 0 8px;
  background: color-mix(in srgb, var(--cg-background) 88%, transparent);
  box-shadow: inset 4px 0 var(--cg-color, transparent);
  font-size: 12px;
  font-weight: 700;
  line-height: 22px;
  text-overflow: ellipsis;
  white-space: nowrap;
}
/* It only holds the dates, and each track has a line of its own. */
.cg-split .cg-line { background: var(--cg-line); box-shadow: none; }
.cg-split .cg-line svg { display: none; }
.cg-names-beside .cg-track span { display: none; }
.cg-names-beside :is(.cg-stage, .cg-overview) { margin-left: 140px; }
.cg-track-names { position: absolute; bottom: 0; left: 0; width: 140px; overflow: clip; }
.cg-track-names div { position: absolute; right: 0; left: 0; display: flex; align-items: flex-start; padding: 10px 10px 0 16px; border: 0 solid var(--cg-hairline); border-top-width: 1px; border-left: 5px solid var(--cg-color, var(--cg-line)); background: color-mix(in srgb, var(--cg-surface) 70%, transparent); font: var(--cg-title-weight, 600) 15px/1.2 var(--cg-title-font, inherit); }
[data-direction='horizontal'] .cg-track { border-top-width: 1px; }
[data-direction='horizontal'] .cg-track::before { top: var(--cg-line-at); right: 0; left: 0; height: 2px; }
[data-direction='horizontal'] .cg-track span { max-width: 60%; }
[data-direction='vertical'] .cg-track { border-left-width: 1px; }
[data-direction='vertical'] .cg-track::before { top: 0; bottom: 0; left: var(--cg-line-at); width: 2px; }
[data-direction='vertical'] .cg-track span { right: 0; left: 0; }
.cg-span { position: absolute; border-radius: 99px; background: var(--cg-color, var(--cg-accent)); opacity: 0.65; cursor: pointer; }
.cg-span:hover, .cg-span.cg-selected { opacity: 1; }
.cg-events { position: absolute; top: 0; left: 0; margin: 0; padding: 0; list-style: none; }
.cg-event {
  position: absolute;
  top: 0;
  left: 0;
  width: 0;
  height: 0;
  margin: 0;
  padding: 0;
  border: 0;
  background: none;
  color: inherit;
  font: inherit;
  text-align: start;
  cursor: pointer;
}
.cg-event:focus { outline: none; }
.cg-dot {
  position: absolute;
  top: 0;
  left: 0;
  width: 10px;
  height: 10px;
  margin: -5px;
  border: 2px solid var(--cg-background);
  border-radius: 50%;
  background: var(--cg-color, var(--cg-accent));
}
/* Above the lines to the cards, which would show inside. */
.cg-rings .cg-dot { z-index: 1; pointer-events: none; width: 13px; height: 13px; margin: -6.5px; border: 3px solid var(--cg-color, var(--cg-accent)); background: var(--cg-surface); }
/* The mark is inside, because the dot's own transform puts it in place. */
.cg-diamonds .cg-dot { z-index: 1; pointer-events: none; width: 11px; height: 11px; margin: -5.5px; border: 0; border-radius: 0; background: none; }
.cg-diamonds .cg-dot::before { content: ''; display: block; height: 100%; transform: rotate(45deg); border: 1.5px solid var(--cg-text); background: var(--cg-color, var(--cg-accent)); box-shadow: 0 0 0 2px var(--cg-background); }
.cg-pins .cg-dot { z-index: 1; pointer-events: none; width: 15px; height: 15px; margin: -7.5px; border: 1.5px solid var(--cg-surface); background: radial-gradient(circle at 34% 32%, rgb(255 255 255 / 0.8) 0 1.6px, transparent 2.4px) var(--cg-color, var(--cg-accent)); box-shadow: 2px 3px 2px rgb(0 0 0 / 0.28); }
.cg-pins .cg-line { box-shadow: 1px 3px 1px rgb(0 0 0 / 0.16); }
.cg-covers { position: absolute; inset: 0; width: 100%; height: 100%; overflow: visible; pointer-events: none; fill: none; }
.cg-covers .cg-edge { stroke: var(--cg-line-edge, var(--cg-background)); }
.cg-covers path:not(.cg-edge) { stroke: var(--cg-color, var(--cg-accent)); stroke-linecap: butt; }
.cg-stem { position: absolute; z-index: 0; background: var(--cg-line); opacity: 0.6; }
.cg-card {
  position: absolute;
  z-index: 1;
  padding: 5px 13px;
  overflow: hidden;
  border: 1px solid var(--cg-hairline);
  border-radius: var(--cg-corners);
  background: var(--cg-surface);
  box-shadow: var(--cg-shadow);
  transition: border-color 0.15s, box-shadow 0.15s;
  /* Lets what is inside fit itself to the height of the card. */
  container: cg-card / size;
}
.cg-title {
  display: -webkit-box;
  overflow: hidden;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  font-family: var(--cg-title-font, inherit);
  font-weight: var(--cg-title-weight, 600);
  line-height: 1.2;
}
/* A line that doesn't fit wraps into a second column, which is out of sight. */
.cg-text { display: flex; flex-flow: column wrap; align-content: flex-start; justify-content: center; height: 100%; overflow: hidden; }
.cg-text > * { width: 100%; }
/* Fills the end of the card, from edge to edge. */
.cg-picture { float: right; width: 64px; height: calc(100% + 10px); margin: -5px -13px -5px 10px; object-fit: cover; background: color-mix(in srgb, var(--cg-text) 7%, var(--cg-surface)); }
.cg-faded .cg-picture { opacity: 0.4; }
/* A thin card needs all of its width for the text. */
@container cg-card (max-width: 130px) { .cg-picture { display: none; } }
@container cg-card (min-width: 220px) { .cg-picture { width: 84px; } }
.cg-more { overflow: hidden; font-size: 12px; text-overflow: ellipsis; white-space: nowrap; }
.cg-more:empty { display: none; }
/* A wide merged card has its date next to the count, which leaves two lines for what is inside. */
@container cg-card (min-width: 190px) and (min-height: 48px) {
  .cg-merged .cg-text { display: grid; grid-template-columns: auto minmax(0, 1fr); gap: 1px 8px; align-content: center; align-items: baseline; }
  .cg-merged .cg-more { display: -webkit-box; grid-column: 1 / 3; -webkit-box-orient: vertical; -webkit-line-clamp: 2; white-space: normal; }
}
/* What the theme has for an era. It takes the colour of the card's text, unless it is an image. */
.cg-symbol { position: absolute; inset: 0 8px 0 auto; display: flex; align-items: center; justify-content: center; width: 34px; color: var(--cg-color, inherit); font-size: 28px; line-height: 1; }
.cg-symbol img { display: block; max-width: 100%; height: min(36px, 80%); object-fit: contain; }
.cg-strip .cg-symbol { bottom: 24px; }
.cg-symbol.cg-wide { width: 72px; }
.cg-symbol.cg-wide img { height: min(52px, 92%); }
.chronoglade .cg-symbol.cg-wide:not([hidden]) ~ .cg-text > :not(.cg-more) { padding-right: 84px; }
.chronoglade .cg-symbol:not([hidden]) ~ .cg-text > :not(.cg-more) { padding-right: 46px; }
/* Drawn for the card, so it is shown as it is, without cutting anything off. */
.cg-picture.cg-art { background: none; object-fit: contain; object-position: right; }
.cg-plain-groups .cg-merged .cg-card { background: var(--cg-surface); }
.cg-plain-groups[data-direction='vertical'] .cg-chapter .cg-card { border-color: transparent; border-bottom-color: var(--cg-hairline); border-radius: 0; background: none; box-shadow: none; }
.chronoglade.cg-plain-groups[data-direction='vertical'] .cg-chapter .cg-text > * { padding-left: 0; }
.chronoglade.cg-plain-groups[data-direction='vertical'] .cg-symbol { right: 0; }
.chronoglade.cg-plain-groups[data-direction='vertical'] .cg-symbol:not([hidden]) ~ .cg-text > :not(.cg-more) { padding-right: 34px; }
.chronoglade.cg-plain-groups[data-direction='vertical'] .cg-symbol.cg-wide:not([hidden]) ~ .cg-text > :not(.cg-more) { padding-right: 78px; }
.cg-plain-groups[data-direction='vertical'] .cg-chapter .cg-card::before { content: none; }
.cg-plain-groups[data-direction='vertical'] .cg-chapter .cg-more { border: 0; background: none; color: var(--cg-muted); line-height: 18px; }
.cg-plain-groups .cg-chapter .cg-title { font-family: var(--cg-heading-font, var(--cg-title-font, inherit)); font-size: 1.2em; }
.cg-plain-groups .cg-chapter.cg-long .cg-title { font-size: 1em; }
.cg-slim.cg-plain-groups .cg-chapter.cg-long .cg-title { font-size: 0.93em; }
.chronoglade.cg-slim.cg-plain-groups[data-direction='vertical'] .cg-symbol { width: 28px; }
.chronoglade.cg-slim.cg-plain-groups[data-direction='vertical'] .cg-symbol.cg-wide { width: 56px; }
.chronoglade.cg-slim.cg-plain-groups[data-direction='vertical'] .cg-symbol:not([hidden]) ~ .cg-text > :not(.cg-more) { padding-right: 29px; }
.chronoglade.cg-slim.cg-plain-groups[data-direction='vertical'] .cg-symbol.cg-wide:not([hidden]) ~ .cg-text > :not(.cg-more) { padding-right: 60px; }
/* The rows say which era it is. */
.cg-plain-groups .cg-era { background: none; }
.cg-plain-groups[data-direction='vertical'][data-display='groups'] .cg-era.cg-unnamed::before { content: none; }
.cg-plain-groups[data-direction='vertical'] .cg-chapter.cg-selected .cg-card { border-color: var(--cg-accent); border-radius: var(--cg-corners); }
/* How much more there is goes in a strip along the foot of the card. */
.chronoglade .cg-strip .cg-card { padding: 0; }
.cg-strip .cg-text > * { padding-inline: 13px; }
.chronoglade .cg-strip .cg-text { display: flex; flex-flow: column nowrap; justify-content: center; gap: 0; }
.cg-strip .cg-title { display: block; margin-top: auto; text-overflow: ellipsis; white-space: nowrap; }
.cg-strip .cg-date { margin-bottom: auto; }
.chronoglade .cg-strip .cg-more { display: flex; flex: none; gap: 10px; justify-content: space-between; border-top: 1px solid var(--cg-hairline); background: color-mix(in srgb, var(--cg-accent) 8%, transparent); line-height: 23px; white-space: nowrap; }
.cg-strip.cg-colored .cg-text > * { padding-left: 21px; }
.cg-strip.cg-colored .cg-card::before { inset-block: 8px 31px; }
.cg-merged .cg-card {
  background: color-mix(in srgb, var(--cg-accent) 10%, var(--cg-surface));
  box-shadow: 4px 4px 0 -1px color-mix(in srgb, var(--cg-accent) 5%, var(--cg-surface)), 4px 4px 0 0 var(--cg-hairline), var(--cg-shadow);
}
/* These look like the event that they lead with. */
.cg-merged.cg-led .cg-card { background: var(--cg-surface); box-shadow: var(--cg-shadow); }
.cg-more b { flex: none; color: var(--cg-accent); }
.cg-rest { font-size: 11px; overflow: hidden; text-overflow: ellipsis; }
/* Too low for the strip. */
@container cg-card (max-height: 56px) {
  .chronoglade .cg-strip .cg-more { display: none; }
  .cg-strip .cg-symbol { bottom: 0; }
  .cg-strip.cg-colored .cg-card::before { inset-block: 9px; }
}
/* Too low for two lines and the date. */
@container cg-card (max-height: 3.3em) {
  .cg-text { flex-wrap: nowrap; }
  .cg-title { -webkit-line-clamp: 1; }
  .cg-more { display: none; }
}
.cg-colored .cg-card { padding-left: 21px; }
.cg-colored .cg-card::before { content: ''; position: absolute; inset: 9px auto 9px 8px; width: 4px; border-radius: 2px; background: var(--cg-color); }
.cg-top-colors .cg-colored .cg-card { padding-left: 13px; }
.cg-top-colors .cg-strip.cg-colored .cg-text > * { padding-left: 13px; }
.cg-top-colors .cg-strip.cg-colored .cg-card { padding-left: 0; }
.cg-top-colors .cg-colored .cg-card::before { inset: 0 0 auto !important; width: auto; height: 4px; border-radius: 0; }
.cg-top-colors .cg-details { border-top: 5px solid var(--cg-event-color, var(--cg-accent)); }
.cg-mark { margin-right: 5px; font-style: normal; font-weight: 400; }
.cg-mark img { display: inline-block; width: 1.2em; height: 1.2em; margin: 0; border-radius: 0; object-fit: contain; vertical-align: -0.2em; }
.cg-swatch { display: inline-block; flex: none; width: 10px; height: 10px; margin-right: 6px; border-radius: 50%; background: var(--cg-color); }
/* An era's card has the name of an event there. */
.cg-event:not(.cg-chapter) .cg-date, :is(.cg-details-date, .cg-heading-dates, .cg-range, .cg-tick) { font-family: var(--cg-date-font, inherit); }
.cg-date { overflow: hidden; color: var(--cg-muted); font-size: 12px; text-overflow: ellipsis; white-space: nowrap; }
.chronoglade [hidden] { display: none; }
.cg-event.cg-faded .cg-card::before, .cg-event.cg-faded .cg-mark, .cg-event.cg-faded .cg-dot { opacity: 0.4; }
/* Quieter, but the text stays easy to read. */
.cg-event.cg-faded .cg-card { border-color: var(--cg-line); border-style: dashed; background: var(--cg-background); box-shadow: none; }
.cg-event.cg-faded .cg-title { color: var(--cg-muted); font-weight: 400; }
.cg-event.cg-match .cg-card { border-color: var(--cg-match); box-shadow: 0 0 0 2px var(--cg-match); }
.cg-event.cg-match.cg-merged .cg-date { color: var(--cg-text); font-weight: 600; }
.cg-span.cg-faded { opacity: 0.25; }
/* On a touch screen it would stay after a tap, and look like something is on. */
@media (hover: hover) { .cg-event:hover .cg-card { border-color: var(--cg-accent); } }

.cg-event.cg-selected .cg-card { z-index: 3; border-color: var(--cg-accent); box-shadow: 0 0 0 1px var(--cg-accent), var(--cg-shadow); }
.cg-event:focus-visible .cg-card { outline: 3px solid var(--cg-accent); outline-offset: 2px; }
/* The app's own components start from nothing. */
.cg-event.cg-custom .cg-card { display: block; padding: 0; border: 0; border-radius: 0; background: none; box-shadow: none; }
.cg-event.cg-custom .cg-card::before { content: none; }
.cg-era.cg-custom { background: none; }
.cg-era.cg-custom > div { position: absolute; overflow: hidden; }
.cg-trail {
  position: relative;
  display: flex;
  gap: 8px;
  align-items: center;
  padding: 8px 10px;
  border-bottom: 1px solid var(--cg-hairline);
  background: var(--cg-surface);
}
.cg-trail ol { display: flex; flex: 1; flex-wrap: wrap; min-width: 0; margin: 0; padding: 0 4px; list-style: none; font-size: 13px; }
.cg-trail .cg-return { display: none; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
/* The name of the era on screen stays, because it follows the view. */
.cg-away > button:not(.cg-return), .cg-away:not(.cg-in-era) > ol, .cg-away li:not(:last-child) { display: none; }
.cg-away > .cg-return { display: block; }
.cg-away.cg-in-era:not(.cg-headed) > .cg-return { max-width: 60%; }
.cg-trail.cg-away li::before { content: none; }
.cg-trail li { color: var(--cg-muted); }
.cg-trail li + li::before { content: '›'; padding: 0 6px; }
/* Deep inside merged cards, a phone has no room for every step. */
.cg-narrow .cg-trail li:not(:first-child, :last-child) { position: absolute; clip-path: inset(50%); }
.cg-heading { min-width: 0; }
.cg-heading-image img { display: block; width: auto; max-width: 100%; height: 34px; }
.cg-heading-name { display: block; font: 400 28px/1.15 var(--cg-heading-font, var(--cg-title-font, inherit)); }
.cg-heading-dates { color: var(--cg-muted); }
.cg-headed ol { position: absolute; clip-path: inset(50%); }
.cg-headed { flex-wrap: wrap; }
.cg-headed .cg-heading { display: flex; flex: 1 0 100%; flex-wrap: wrap; order: 1; gap: 0 12px; align-items: baseline; padding: 0 6px 4px; }
/* Beside the buttons, which are never wider than this. */
/* Always two lines, so that nothing jumps when the name changes along the way. */
.cg-compact .cg-heading-name { flex: 0 0 100%; overflow: hidden; font-size: 24px; text-overflow: ellipsis; white-space: nowrap; }
.cg-compact .cg-trail .cg-heading-image { position: absolute; top: 15px; right: 14px; left: 172px; }
.cg-compact .cg-trail .cg-heading-image img { margin: 0 auto; }
.cg-compact .cg-trail.cg-away .cg-heading-image { display: none; }
.chronoglade:not(.cg-compact) .cg-headed .cg-heading { order: 0; flex: 1; gap: 4px 16px; align-items: center; padding: 0 12px; }
.cg-short .cg-heading-image, .cg-short .cg-heading-dates { display: none; }
.cg-textured > .cg-trail { border-color: transparent; background: none; }
.cg-trail li[aria-current] { color: var(--cg-text); font-weight: 600; }
.cg-bar {
  display: flex;
  gap: 8px;
  align-items: center;
  padding: 8px 10px;
  border-top: 1px solid var(--cg-hairline);
  background: var(--cg-surface);
}
.cg-whole { white-space: nowrap; }
.cg-range { flex: 1; min-width: 0; padding-inline: 4px; color: var(--cg-muted); font-size: 13px; }
.chronoglade button:not(.cg-event) {
  min-width: 44px;
  height: 44px;
  padding: 0 14px;
  /* Shows in high contrast mode. */
  border: 1px solid transparent;
  border-radius: var(--cg-button-corners);
  background: color-mix(in srgb, var(--cg-text) 7%, var(--cg-surface));
  color: var(--cg-text);
  transition: background-color 0.15s;
  font: 600 14px/1 var(--cg-font);
  white-space: nowrap;
  cursor: pointer;
}
@media (hover: hover) { .chronoglade button:not(.cg-event):hover { background: color-mix(in srgb, var(--cg-text) 14%, var(--cg-surface)); } }
.chronoglade button:disabled, .chronoglade button[aria-disabled='true'] { opacity: 0.45; cursor: default; }
.cg-icon { display: block; margin: auto; fill: none; stroke: currentColor; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; }
.chronoglade button:has(.cg-icon) { position: relative; padding: 0; }
.cg-bar button:is([aria-expanded='true'], [aria-pressed='true']) { border-color: var(--cg-accent); background: color-mix(in srgb, var(--cg-accent) 18%, var(--cg-surface)); }
.cg-bar button.cg-filtering::after {
  content: '';
  position: absolute;
  top: 6px;
  right: 6px;
  width: 9px;
  height: 9px;
  border-radius: 50%;
  background: var(--cg-match);
}
.cg-textured.cg-short > .cg-bar { border-color: transparent; background: none; }
/* On a bar of its own, with the background all around it. */
.cg-floating:not(.cg-reading, .cg-short) > .cg-bar {
  align-self: center;
  gap: 2px;
  max-width: calc(100% - 16px);
  margin: 8px;
  padding: 5px 6px 5px 16px;
  border: 0;
  border-radius: calc(var(--cg-button-corners) + 6px);
  background: var(--cg-bar, var(--cg-text));
  color: var(--cg-bar-text, var(--cg-background));
  box-shadow: 0 8px 24px rgb(0 0 0 / 0.28);
}
.cg-floating:not(.cg-reading, .cg-short) > .cg-bar .cg-range { margin-right: 8px; color: inherit; font-weight: 600; }
.chronoglade.cg-floating:not(.cg-reading, .cg-short) > .cg-bar button { background: none; color: inherit; }
.chronoglade.cg-floating:not(.cg-reading, .cg-short) > .cg-bar button:is([aria-expanded='true'], [aria-pressed='true']) { border-color: transparent; background: color-mix(in srgb, currentColor 28%, transparent); }
@media (hover: hover) { .chronoglade.cg-floating:not(.cg-reading, .cg-short) > .cg-bar button:not([aria-pressed='true']):hover { background: color-mix(in srgb, currentColor 14%, transparent); } }
.cg-floating > .cg-bar button:focus-visible { outline-color: currentColor; outline-offset: -3px; }
/* A second line inside the edge. */
.cg-double.cg-floating:not(.cg-reading, .cg-short) > .cg-bar, .chronoglade.cg-double :is(.cg-details, .cg-options) { border: 1px solid var(--cg-line); outline: 1px solid var(--cg-line); outline-offset: -5px; }
.chronoglade.cg-double :is(.cg-details, .cg-options) { border-radius: var(--cg-corners); }
.cg-double .cg-details-top { padding-top: 12px; }
.cg-textured .cg-overview { border-color: transparent !important; background: none; }
.cg-floating.cg-narrow:not(.cg-reading) > .cg-bar { padding-left: 14px; }
.cg-floating.cg-narrow:not(.cg-reading, .cg-short) > .cg-bar .cg-range { margin-right: 0; font-size: 13px; }
.chronoglade.cg-slim .cg-bar .cg-range.cg-long { font-size: 11px; }
.cg-narrow .cg-bar { gap: 4px; }
/* Two choices side by side, with the one that is on filled in. */
.cg-display { display: flex; flex: none; align-self: center; gap: 2px; margin: 6px 8px; padding: 3px; border-radius: calc(var(--cg-button-corners) + 3px); background: color-mix(in srgb, var(--cg-text) 12%, transparent); }
.chronoglade .cg-display button { min-width: 0; height: 32px; padding: 0 14px; background: none; font-size: 13px; }
.chronoglade .cg-display button[aria-pressed='true'] { background: var(--cg-text); color: var(--cg-background); }
.cg-reading .cg-display { display: none; }
/* Zooming out gets to the same place. */
.cg-slim .cg-fit { display: none; }
.cg-empty { position: absolute; top: 50%; right: 0; left: 0; margin: 24px; color: var(--cg-muted); text-align: center; pointer-events: none; }

.cg-hint { position: absolute; z-index: 3; top: 50%; left: 50%; margin: 0; padding: 10px 16px; transform: translate(-50%, -50%); border-radius: var(--cg-corners); background: var(--cg-text); color: var(--cg-background); font-weight: 600; pointer-events: none; }

.cg-overview { position: relative; flex: none; overflow: clip; background: var(--cg-surface); user-select: none; -webkit-user-select: none; cursor: pointer; }
[data-direction='horizontal'] .cg-overview { height: 37px; border-top: 1px solid var(--cg-hairline); }
[data-direction='vertical'] .cg-overview { width: 37px; border-left: 1px solid var(--cg-hairline); }
.cg-overview svg { display: block; pointer-events: none; }
.cg-overview-era { --cg-era-tint: var(--cg-accent); fill: var(--cg-era, var(--cg-era-tint)); opacity: 0.18; }
.cg-overview-era[data-tint='1'] { --cg-era-tint: #a8792c; }
.cg-marks { fill: none; stroke: var(--cg-overview, var(--cg-accent)); stroke-width: 2; }
.cg-overview svg:has(.cg-area) .cg-overview-era { opacity: 0; }
.cg-marks.cg-area { fill: var(--cg-overview, var(--cg-line)); stroke: none; opacity: 0.55; }
.cg-marks.cg-faded { opacity: 0.3; }
.cg-marks.cg-faded + .cg-marks { stroke: var(--cg-match); }
.cg-window {
  position: absolute;
  border: 2px solid var(--cg-accent);
  border-radius: 10px;
  background: color-mix(in srgb, var(--cg-accent) 12%, transparent);
  cursor: grab;
}
.cg-dragging .cg-window { cursor: grabbing; }
.cg-window:focus-visible { outline: 3px solid var(--cg-accent); outline-offset: -5px; }
[data-direction='horizontal'] .cg-window { height: 100%; }
[data-direction='vertical'] .cg-window { width: 100%; }
/* Bigger than they look, so that a finger can find them. They stick out more than in, to leave room to grab the window. */
.cg-handle { position: absolute; }
.cg-handle::before { content: ''; position: absolute; border-radius: 4px; background: var(--cg-accent); }
[data-direction='horizontal'] .cg-handle { width: 26px; height: 100%; margin-left: -6px; cursor: ew-resize; }
[data-direction='horizontal'] .cg-handle[data-end='start'] { margin-left: -20px; }
[data-direction='horizontal'] .cg-handle::before { top: 9px; bottom: 9px; left: 2px; width: 7px; }
[data-direction='horizontal'] .cg-handle[data-end='start']::before { left: 17px; }
[data-direction='vertical'] .cg-handle { width: 100%; height: 26px; margin-top: -6px; cursor: ns-resize; }
[data-direction='vertical'] .cg-handle[data-end='start'] { margin-top: -20px; }
[data-direction='vertical'] .cg-handle::before { top: 2px; right: 9px; left: 9px; height: 7px; }
[data-direction='vertical'] .cg-handle[data-end='start']::before { top: 17px; }

/* A row that scrolls sideways when it doesn't fit. */
.cg-quick { position: relative; display: flex; flex: none; gap: 7px; padding: 6px 14px 8px; overflow-x: auto; scrollbar-width: none; overscroll-behavior-x: contain; }
.chronoglade .cg-quick button { position: relative; display: flex; flex: none; gap: 7px; align-items: center; min-width: 0; height: 32px; padding: 0 12px; border: 1px solid var(--cg-hairline); background: color-mix(in srgb, var(--cg-surface) 82%, transparent); font: var(--cg-title-weight, 600) 14px/1 var(--cg-title-font, var(--cg-font)); }
/* As easy to tap as the others. */
.cg-quick button::after { content: ''; position: absolute; inset: -6px -3px; }
.chronoglade .cg-quick button[aria-pressed='true'] { border-color: var(--cg-text); background: var(--cg-text); color: var(--cg-surface); }
.cg-quick :is(.cg-swatch, .cg-mark) { margin: 0; }
.cg-quick .cg-swatch { box-shadow: 0 0 0 1.5px var(--cg-surface); }
.cg-short .cg-quick { display: none; }
.cg-search { display: flex; gap: 6px; align-items: center; padding: 8px 10px 4px; border-top: 1px solid var(--cg-hairline); background: var(--cg-surface); }
.cg-search + .cg-bar { border-top-color: transparent; }
.cg-search[hidden] + .cg-bar { border-top-color: var(--cg-hairline); }
.cg-search input, .cg-options select {
  min-width: 0;
  height: 44px;
  padding: 0 16px;
  border: 1px solid var(--cg-line);
  border-radius: var(--cg-button-corners);
  background: var(--cg-surface);
  color: inherit;
  /* Any smaller and iPhones zoom the page in. */
  font: 16px/1 var(--cg-font);
}
.cg-search input { flex: 1; }
.cg-options select { padding-right: 38px; appearance: none; }
.cg-options-split { position: relative; }
.cg-options-split::after { content: ''; position: absolute; right: 18px; bottom: 19px; width: 7px; height: 7px; border: solid; border-width: 0 2px 2px 0; transform: rotate(45deg); pointer-events: none; }
.cg-search input:focus-visible, .cg-options select:focus-visible, .cg-options input:focus-visible, .cg-details a:focus-visible { outline: 3px solid var(--cg-accent); outline-offset: 1px; }
.cg-search-status { color: var(--cg-muted); font-size: 13px; white-space: nowrap; }

.cg-details, .cg-options {
  position: absolute;
  z-index: 4;
  display: flex;
  flex-direction: column;
  border: 1px solid var(--cg-hairline);
  border-radius: calc(var(--cg-corners) + 4px);
  background: var(--cg-surface);
  box-shadow: 0 2px 6px rgb(0 0 0 / 0.1), 0 8px 28px rgb(0 0 0 / 0.18);
  overflow: clip;
}
.cg-details { top: 8px; right: 8px; bottom: 8px; width: var(--cg-details-width, 340px); max-width: calc(100% - 16px); }
.cg-options { right: 8px; bottom: 8px; width: 320px; max-height: calc(100% - 16px); z-index: 5; }
.cg-narrow .cg-details { top: auto; right: 0; bottom: 0; left: 0; width: auto; height: 45%; margin: 0; }
.cg-narrow .cg-options { right: 0; bottom: 0; left: 0; width: auto; max-height: 85%; }
.cg-narrow :is(.cg-details, .cg-options) { border-width: 1px 0 0; border-radius: calc(var(--cg-corners) + 6px) calc(var(--cg-corners) + 6px) 0 0; }
.cg-details-top, .cg-options-top { display: flex; flex: none; gap: 12px; align-items: center; padding: 8px 12px 2px; }
.cg-details-top { gap: 4px 6px; }
.cg-details-close { margin-left: 6px; }
/* Small, because the text matters more, but as easy to tap as the others. */
.chronoglade :is(.cg-details-top, .cg-options-top) button { min-width: 32px; width: 32px; height: 32px; background: none; color: var(--cg-muted); }
@media (hover: hover) { .chronoglade :is(.cg-details-top, .cg-options-top) button:hover { background: color-mix(in srgb, var(--cg-text) 9%, transparent); color: var(--cg-text); } }
:is(.cg-details-top, .cg-options-top) button::after { content: ''; position: absolute; inset: -6px; }
:is(.cg-details-top, .cg-options-top) .cg-icon { width: 18px; height: 18px; }
.cg-details-count { color: var(--cg-muted); font-size: 13px; }
.cg-details-expand, .cg-options-top button { margin-left: auto; }
.cg-details-body, .cg-options-body { flex: 1; min-height: 0; padding: 8px 18px 18px; overflow-y: auto; overscroll-behavior: contain; }
.cg-details h2, .cg-options h2 { margin: 0; font-family: var(--cg-title-font, inherit); font-size: 20px; font-weight: var(--cg-title-weight, 700); line-height: 1.25; }
.cg-options h2 { padding-left: 8px; font-size: 15px; }
.cg-details h2 { font-family: var(--cg-heading-font, var(--cg-title-font, inherit)); }
.cg-details h2:focus { outline: none; }
.cg-details p { margin: 10px 0 0; line-height: 1.5; }
.cg-details .cg-details-date { margin-top: 4px; color: var(--cg-muted); }
.cg-details figure, .cg-reader figure { margin: 12px 0 0; }
.cg-details img { display: block; width: auto; max-width: 100%; max-height: 420px; border-radius: 12px; }
.cg-details figcaption, .cg-reader figcaption { margin-top: 6px; color: var(--cg-muted); font-size: 12px; }
.cg-details .cg-drawing img { width: auto; height: 96px; border-radius: 0; }
.cg-broken img { max-height: none; font-style: italic; }
/* Over everything but the buttons. The text stays narrow enough to read. */
.chronoglade .cg-details.cg-expanded { top: 8px; right: 8px; bottom: 8px; left: 8px; width: auto; height: auto; border-width: 1px; border-radius: calc(var(--cg-corners) + 4px); }
.cg-expanded .cg-details-body { font-size: 16px; }
.cg-expanded .cg-details-body > * { max-width: 760px; margin-inline: auto; }
.cg-expanded h2 { font-size: 26px; }
.cg-expanded img { max-height: 60vh; }
/* Leaves the start of the text in sight. */
.cg-narrow .cg-details:not(.cg-expanded) img { max-height: 180px; }
.cg-details ul { margin: 10px 0 0; padding-left: 20px; line-height: 1.5; }
.cg-details a { position: relative; color: var(--cg-accent); }
:is(.cg-details, .cg-reader) a .cg-icon { display: inline-block; width: 14px; height: 14px; margin: 0 0 0 4px; vertical-align: -1px; }
.chronoglade .cg-details-tags { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 14px; padding: 0; list-style: none; }
.cg-details-tags li { display: flex; gap: 6px; align-items: center; padding: 3px 11px; border: 1px solid color-mix(in srgb, var(--cg-color, var(--cg-text)) 30%, transparent); background: color-mix(in srgb, var(--cg-color, var(--cg-text)) 9%, var(--cg-surface)); border-radius: 99px; font-size: 12px; line-height: 18px; }
.cg-details-tags .cg-mark { display: flex; margin: 0; }
.cg-options-split { display: flex; flex-direction: column; align-items: stretch; gap: 4px; margin-bottom: 14px; font-weight: 600; }
:is(.cg-options, .cg-reader-filters) fieldset { min-width: 0; margin: 0 0 14px; padding: 0; border: 0; }
:is(.cg-options, .cg-reader-filters) legend { float: left; padding: 0; font-weight: 600; line-height: 36px; }
.cg-options-all { display: flex; gap: 6px; justify-content: flex-end; }
.cg-options-all button { height: 36px !important; font-size: 13px !important; }
:is(.cg-options, .cg-reader-filters) fieldset label { display: flex; flex-direction: row; clear: both; gap: 10px; align-items: center; min-height: 36px; cursor: pointer; }
:is(.cg-options, .cg-reader-filters) input { width: 18px; height: 18px; margin: 0; accent-color: var(--cg-accent); }
.chronoglade button:not(.cg-event):focus-visible { outline: 3px solid var(--cg-accent); outline-offset: 2px; }
/* Room to tap one link without the next. */
.cg-details-links li { padding: 3px 0; }
/* Always there, beside everything else. */
.cg-paned { display: grid; grid-template-rows: auto minmax(0, 1fr) auto auto; grid-template-columns: minmax(0, 1fr) min(var(--cg-details-width), 50%); }
.cg-paned > .cg-trail { grid-row: 1; }
.cg-paned > .cg-body { grid-row: 2; }
.cg-paned > .cg-search { grid-row: 3; }
.cg-paned > .cg-bar { grid-row: 4; }
.cg-paned.cg-floating > .cg-bar { justify-self: center; }
.cg-details.cg-pane { position: relative; inset: auto; grid-row: 1 / 5; grid-column: 2; width: auto; max-width: none; margin: 8px; }
.cg-pane :is(.cg-details-expand, .cg-details-close) { display: none; }
.cg-pane .cg-details-top { padding: 8px 14px 12px; }
.cg-pane .cg-details-body { display: flex; flex-direction: column; padding: 18px 22px; }
.cg-pane .cg-details-body[hidden] { display: none; }
.cg-pane h2 { font-size: 26px; }
/* The first image goes above the title, from edge to edge. */
.cg-pane .cg-details-body > div:not([hidden]):not(:last-child) { display: contents; }
.cg-pane .cg-details-body > div:not(:last-child) > figure:first-of-type:not(.cg-broken) { order: -1; margin: -18px -22px 14px; }
.cg-pane .cg-details-body > div:not(:last-child) > figure:first-of-type img { width: 100%; max-height: 42vh; border-radius: 0; object-fit: cover; object-position: 50% 25%; }
.cg-pane .cg-details-body > div:not(:last-child) > figure:first-of-type figcaption { padding: 0 22px; }
.cg-details-empty { margin: auto; padding: 24px; color: var(--cg-muted); text-align: center; }
.cg-details-empty .cg-heading-image img { width: 320px; height: auto; max-height: 90px; margin: 0 auto 18px; }
.cg-details .cg-details-title { margin: 0; color: var(--cg-text); font: var(--cg-title-weight, 600) 26px/1.2 var(--cg-heading-font, var(--cg-title-font, inherit)); }
.cg-pane .cg-details-body > div:not(:last-child) > figure.cg-drawing:first-of-type { margin: 0 0 14px; }
.cg-pane .cg-details-body > div:not(:last-child) > figure.cg-drawing:first-of-type img { width: auto; height: 150px; object-fit: contain; }
/* A wide pane is for reading. */
.cg-pane { container: cg-pane / inline-size; }
@container cg-pane (min-width: 500px) {
  .cg-pane .cg-details-body { padding: 34px 48px; font-size: 18px; }
  .cg-pane h2 { font-size: 38px; }
  .cg-pane .cg-details-body > div:not(:last-child) > figure:first-of-type:not(.cg-broken, .cg-drawing) { margin: -34px -48px 20px; }
  .cg-pane .cg-details-body > div:not(:last-child) > figure:first-of-type figcaption { padding: 0 48px; }
  .cg-pane .cg-details-top { padding: 12px 40px 16px; }
  .cg-details .cg-details-title { font-size: 34px; }
}
.cg-details.cg-dialog { inset: 0; z-index: 8; width: calc(100% - 24px); max-width: var(--cg-details-width); height: fit-content; max-height: calc(100% - 24px); margin: auto; }
.chronoglade .cg-dialog.cg-expanded { max-width: none; height: auto; margin: 0; }
.cg-shade { position: absolute; inset: 0; z-index: 7; background: rgb(0 0 0 / 0.45); }
/* Little height, so the buttons go beside the timeline. */
.cg-short:not(.cg-reading) { display: grid; grid-template-rows: auto minmax(0, 1fr) auto; grid-template-columns: minmax(0, 1fr) auto; }
.cg-short:not(.cg-reading) > :is(.cg-trail, .cg-body, .cg-search) { grid-column: 1; }
.cg-short > .cg-trail { grid-row: 1; }
.cg-short > .cg-body { grid-row: 2; }
.cg-short > .cg-search { grid-row: 3; padding-bottom: 6px; }
.cg-short:not(.cg-reading) > .cg-bar {
  display: grid;
  grid-row: 1 / 4;
  grid-column: 2;
  grid-template-columns: 44px 44px;
  align-content: end;
  width: 111px;
  border-top: 0;
  border-left: 1px solid var(--cg-hairline);
}
/* The cards need the room more when there is another row. */
.cg-short:has(> :is(.cg-trail, .cg-search):not([hidden])) .cg-overview { display: none; }
/* Lets the panels cover the overview too. */
.cg-short .cg-body { position: relative; }
.cg-short .cg-main { position: static; }
.cg-short :is(.cg-details-top, .cg-options-top) { padding-block: 2px; }
.cg-short .cg-range { grid-column: 1 / 3; padding: 0; font-size: 12px; }
/* Out of sight until the keyboard reaches it. The view options have a button that anyone can see. */
.chronoglade .cg-switch { position: absolute; z-index: 6; top: 8px; left: 8px; }
.chronoglade:not(.cg-reading) .cg-switch:not(:focus-visible) { clip-path: inset(50%); }

/* The list has the colours of the person's own system, not the theme's. */
.chronoglade.cg-reading {
  --cg-background: Canvas;
  --cg-surface: Canvas;
  --cg-text: CanvasText;
  --cg-muted: CanvasText;
  --cg-line: CanvasText;
  --cg-accent: LinkText;
  --cg-font: system-ui, sans-serif;
  --cg-title-font: inherit;
  --cg-heading-font: inherit;
  --cg-date-font: inherit;
  --cg-corners: 4px;
  --cg-button-corners: 4px;
  --cg-hairline: CanvasText;
  color-scheme: light dark;
  font-size: 1rem;
  line-height: 1.5;
}
.cg-reading .cg-switch { position: static; flex: none; align-self: flex-start; margin: 8px 16px; }
.cg-reader { flex: 1; min-height: 0; padding: 0 16px 24px; overflow-y: auto; overflow-wrap: break-word; border-top: 1px solid var(--cg-line); }
.cg-reader:focus-visible, .cg-reader-event:focus-visible, .cg-reader summary:focus-visible, .cg-reader input:focus-visible, .cg-reader a:focus-visible { outline: 3px solid var(--cg-accent); outline-offset: 2px; }
.cg-reader:focus-visible { outline-offset: -3px; }
.cg-reader > *, .cg-reader section { max-width: 42em; }
.cg-reader h2 { margin: 16px 0 12px; font-size: 1.5em; line-height: 1.25; }
.cg-reader h3 { margin: 32px 0 0; font-size: 1.25em; line-height: 1.25; }
.cg-reader p { margin: 4px 0 0; }
.cg-reader-search label { display: flex; flex-direction: column; gap: 4px; font-weight: 600; }
.cg-reader-search input { width: 100%; height: 44px; padding: 0 10px; border: 1px solid; border-radius: var(--cg-corners); background: Field; color: FieldText; font: inherit; font-weight: 400; }
.cg-reader summary { padding: 10px 0; font-weight: 600; cursor: pointer; }
.cg-reader ol { margin: 12px 0 0; padding: 0; list-style: none; }
.cg-reader-event { padding: 14px 0; border-top: 1px solid var(--cg-line); }
.cg-reader-event ul { margin: 4px 0 0; padding-left: 20px; }
.cg-reader-event img { display: block; max-width: 100%; max-height: 420px; }
.cg-reader a { position: relative; color: LinkText; }
/* The panel's rows already have gaps. */
.cg-options .cg-swatch, .cg-options .cg-mark { margin-right: -4px; }
.cg-hidden {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
}
/* High contrast mode takes away background colours, which these are made of. */
@media (forced-colors: active) {
  .cg-line, .cg-tick::before, .cg-stem, .cg-dot, .cg-span, .cg-track::before, .cg-handle::before { background: CanvasText; forced-color-adjust: none; }
  .cg-swatch, .cg-covers, .cg-colored .cg-card::before { forced-color-adjust: none; }
  .cg-display button[aria-pressed='true'] { border-color: Highlight; }
  .cg-marks { stroke: CanvasText; }
  .cg-event.cg-selected .cg-card, .cg-event.cg-match .cg-card { border: 3px solid Highlight; }
}
`;

const styled = new WeakSet<Document | ShadowRoot>();

/** Adds the styles once to the page, or to the shadow root, that `element` is in. */
export function addStyles(element: Element): void {
  const root = element.getRootNode();
  const target = root instanceof ShadowRoot ? root : element.ownerDocument;
  if (styled.has(target)) return;
  styled.add(target);
  if ('adoptedStyleSheets' in target && typeof CSSStyleSheet.prototype.replaceSync === 'function') {
    const sheet = new CSSStyleSheet();
    sheet.replaceSync(CSS);
    // Placed first, so that the page's own styles win.
    target.adoptedStyleSheets = [sheet, ...target.adoptedStyleSheets];
    return;
  }
  const style = element.ownerDocument.createElement('style');
  style.textContent = CSS;
  (target instanceof Document ? target.head : target).prepend(style);
}
