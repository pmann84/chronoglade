/** Adds a new element to `parent`. */
export function add<K extends keyof HTMLElementTagNameMap>(
  parent: Element,
  tag: K,
  className = '',
  text = '',
): HTMLElementTagNameMap[K] {
  const node = parent.ownerDocument.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  parent.append(node);
  return node;
}

/** Adds a button. `content` is what it shows, and `label` is what a screen reader says. */
export function addButton(
  parent: Element,
  label: string,
  content: string | Node,
  action: () => void,
): HTMLButtonElement {
  const node = add(parent, 'button');
  node.type = 'button';
  node.setAttribute('aria-label', label);
  node.append(content);
  node.addEventListener('click', action);
  return node;
}

export function addSvg<K extends keyof SVGElementTagNameMap>(
  parent: Element,
  tag: K,
  attributes: Record<string, string | number> = {},
): SVGElementTagNameMap[K] {
  const node = parent.ownerDocument.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, String(value));
  parent.append(node);
  return node;
}

/** A line drawing, 20 by 20, in the colour of the text around it. */
export function icon(doc: Document, path: string): SVGElement {
  const holder = doc.createElement('span');
  const svg = addSvg(holder, 'svg', { viewBox: '0 0 20 20', width: 20, height: 20 });
  svg.setAttribute('aria-hidden', 'true');
  svg.classList.add('cg-icon');
  addSvg(svg, 'path', { d: path });
  return svg;
}

export function setText(node: Element, text: string): void {
  if (node.textContent !== text) node.textContent = text;
}
