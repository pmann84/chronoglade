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
.cg-tick { position: absolute; top: 0; left: 0; color: var(--cg-muted); font-size: 12px; white-space: nowrap; }
.cg-tick::before { content: ''; position: absolute; background: var(--cg-line); }
.cg-tick span { position: absolute; padding: 0 3px; background: var(--cg-background); }
.cg-tick.cg-major { color: var(--cg-text); font-weight: 600; }
.cg-events { position: absolute; inset: 0; margin: 0; padding: 0; list-style: none; }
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
  z-index: 2;
  width: 10px;
  height: 10px;
  margin: -5px;
  border: 2px solid var(--cg-background);
  border-radius: 50%;
  background: var(--cg-accent);
}
.cg-dot::before { content: ''; position: absolute; inset: -9px; }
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
.cg-event:hover .cg-card { border-color: var(--cg-accent); }

.cg-event[aria-pressed='true'] .cg-card { z-index: 3; border-color: var(--cg-accent); box-shadow: 0 0 0 1px var(--cg-accent); }
.cg-event:focus-visible .cg-card { outline: 3px solid var(--cg-accent); outline-offset: 2px; }
.cg-bar {
  display: flex;
  gap: 6px;
  align-items: center;
  padding: 6px 8px;
  border-top: 1px solid var(--cg-line);
  background: var(--cg-surface);
}
.cg-range { flex: 1; min-width: 0; padding-inline: 4px; color: var(--cg-muted); font-size: 13px; }
.cg-bar button {
  min-width: 44px;
  height: 44px;
  padding: 0 12px;
  border: 1px solid var(--cg-line);
  border-radius: 8px;
  background: var(--cg-surface);
  color: var(--cg-text);
  font: 600 16px/1 var(--cg-font);
  cursor: pointer;
}
.cg-bar button:hover { border-color: var(--cg-accent); }
.cg-bar button:focus-visible { outline: 3px solid var(--cg-accent); outline-offset: 2px; }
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
