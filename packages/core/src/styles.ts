const CSS = `
.chronoglade {
  --cg-background: #fbfcfa;
  --cg-surface: #ffffff;
  --cg-text: #1d2a22;
  --cg-muted: #55635a;
  --cg-line: #8a998f;
  --cg-accent: #2f6b46;
  --cg-font: system-ui, sans-serif;
  display: flex;
  flex-direction: column;
  box-sizing: border-box;
  width: 100%;
  height: 100%;
  min-height: 240px;
  overflow: clip;
  /* Keeps the cards from covering menus that the page opens over the timeline. */
  isolation: isolate;
  background: var(--cg-background);
  color: var(--cg-text);
  font: 14px/1.3 var(--cg-font);
}
.chronoglade *, .chronoglade *::before { box-sizing: border-box; }
.cg-stage {
  position: relative;
  flex: 1;
  min-height: 0;
  overflow: clip;
  touch-action: none;
  user-select: none;
  -webkit-user-select: none;
  cursor: grab;
}
.cg-stage.cg-dragging { cursor: grabbing; }
.cg-stage:focus-visible { outline: 3px solid var(--cg-accent); outline-offset: -3px; }
.cg-line { position: absolute; background: var(--cg-line); }
.cg-tick { position: absolute; z-index: 1; top: 0; left: 0; color: var(--cg-muted); font-size: 12px; white-space: nowrap; }
.cg-tick::before { content: ''; position: absolute; background: var(--cg-line); }
.cg-tick span, .cg-stretch span { padding: 0 3px; border-radius: 3px; background: var(--cg-background); }
.cg-tick span { position: absolute; }
.cg-tick.cg-major { color: var(--cg-text); font-weight: 600; }
.cg-era {
  --cg-era-tint: var(--cg-accent);
  position: absolute;
  background: color-mix(in srgb, var(--cg-era, var(--cg-era-tint)) 13%, transparent);
}
.cg-era[data-tint='1'] { --cg-era-tint: #a8792c; }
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
[data-direction='vertical'] .cg-era span { padding: 8px 0; writing-mode: vertical-rl; }
.cg-stretch { position: absolute; background: var(--cg-background); }
.cg-stretch::before { content: ''; position: absolute; border: 0 dashed var(--cg-line); }
[data-direction='horizontal'] .cg-stretch { border-inline: 2px solid var(--cg-line); }
[data-direction='horizontal'] .cg-stretch::before { inset: 6px 4px auto; border-top-width: 2px; }
[data-direction='vertical'] .cg-stretch { border-block: 2px solid var(--cg-line); }
[data-direction='vertical'] .cg-stretch::before { inset: 4px auto 4px 6px; border-left-width: 2px; }
.cg-stretch span { position: absolute; z-index: 1; color: var(--cg-muted); font-size: 12px; font-style: italic; }
[data-direction='horizontal'] .cg-stretch span { left: 50%; top: 0; }
[data-direction='vertical'] .cg-stretch span { left: 0; top: 50%; }
.cg-span { position: absolute; border-radius: 3px; background: var(--cg-accent); opacity: 0.65; cursor: pointer; }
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
  background: var(--cg-accent);
}
.cg-stem { position: absolute; z-index: 0; background: var(--cg-line); opacity: 0.6; }
.cg-card {
  position: absolute;
  z-index: 1;
  display: flex;
  flex-direction: column;
  justify-content: center;
  padding: 4px 10px;
  overflow: hidden;
  border: 1px solid var(--cg-line);
  border-radius: 8px;
  background: var(--cg-surface);
}
.cg-title {
  display: -webkit-box;
  overflow: hidden;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  font-weight: 600;
  line-height: 1.2;
}
.cg-date { overflow: hidden; color: var(--cg-muted); font-size: 12px; text-overflow: ellipsis; white-space: nowrap; }
.chronoglade [hidden] { display: none; }
.cg-merged .cg-card {
  background: color-mix(in srgb, var(--cg-accent) 10%, var(--cg-surface));
  box-shadow: 3px 3px 0 -1px var(--cg-surface), 3px 3px 0 0 var(--cg-line);
}
.cg-event:hover .cg-card { border-color: var(--cg-accent); }

.cg-event.cg-selected .cg-card { z-index: 3; border-color: var(--cg-accent); box-shadow: 0 0 0 1px var(--cg-accent); }
.cg-event:focus-visible .cg-card { outline: 3px solid var(--cg-accent); outline-offset: 2px; }
.cg-trail {
  display: flex;
  gap: 6px;
  align-items: center;
  padding: 6px 8px;
  border-bottom: 1px solid var(--cg-line);
  background: var(--cg-surface);
}
.cg-trail ol { display: flex; flex: 1; flex-wrap: wrap; min-width: 0; margin: 0; padding: 0 4px; list-style: none; font-size: 13px; }
.cg-trail li { color: var(--cg-muted); }
.cg-trail li + li::before { content: '›'; padding: 0 6px; }
.cg-trail li[aria-current] { color: var(--cg-text); font-weight: 600; }
.cg-bar {
  display: flex;
  gap: 6px;
  align-items: center;
  padding: 6px 8px;
  border-top: 1px solid var(--cg-line);
  background: var(--cg-surface);
}
.cg-range { flex: 1; min-width: 0; padding-inline: 4px; color: var(--cg-muted); font-size: 13px; }
.cg-bar button, .cg-trail button {
  min-width: 44px;
  height: 44px;
  padding: 0 12px;
  border: 1px solid var(--cg-line);
  border-radius: 8px;
  background: var(--cg-surface);
  color: var(--cg-text);
  font: 600 15px/1 var(--cg-font);
  white-space: nowrap;
  cursor: pointer;
}
.cg-bar button:hover, .cg-trail button:hover { border-color: var(--cg-accent); }
.cg-bar button:focus-visible, .cg-trail button:focus-visible { outline: 3px solid var(--cg-accent); outline-offset: 2px; }
.cg-hidden {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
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
