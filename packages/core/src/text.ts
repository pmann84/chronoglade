import { add, icon } from './dom.js';

const LINK_SCHEMES = ['http:', 'https:', 'mailto:'];
const IMAGE_SCHEMES = ['http:', 'https:', 'data:', 'blob:'];

/** Returns the address if it is safe to use, so that data can't run scripts in the page. */
export function safeUrl(url: unknown, doc: Document, kind: 'link' | 'image'): string | null {
  if (typeof url !== 'string') return null;
  try {
    const { protocol, href } = new URL(url, doc.baseURI);
    return (kind === 'link' ? LINK_SCHEMES : IMAGE_SCHEMES).includes(protocol) ? href : null;
  } catch {
    return null;
  }
}

/** Web pages open in a new tab, so that people keep their place on the timeline. */
export function addLink(parent: Element, label: string, url: string): void {
  const href = safeUrl(url, parent.ownerDocument, 'link');
  if (href === null) {
    parent.append(label);
    return;
  }
  const link = add(parent, 'a', '', label);
  link.href = href;
  // An email address opens the mail app, and a new tab would stay empty.
  if (link.protocol === 'mailto:') return;
  link.target = '_blank';
  link.rel = 'noopener';
  link.append(icon(link.ownerDocument, 'M8 5H4v11h11v-4M11 4h5v5M16 4l-7 7'));
  add(link, 'span', 'cg-hidden', ' (opens in a new tab)');
}

/**
 * Writes text with basic formatting: blank lines between paragraphs, lines that
 * start with "- " for a list, **bold**, *italic* and [links](https://example.com).
 * Anything else is shown as it is, including HTML.
 */
export function addFormatted(parent: Element, text: string): void {
  for (const block of text.trim().split(/\n\s*\n/)) {
    const lines = block.split('\n').map((line) => line.trim());
    if (lines.every((line) => line.startsWith('- '))) {
      const list = add(parent, 'ul');
      for (const line of lines) addInline(add(list, 'li'), line.slice(2));
    } else {
      addInline(add(parent, 'p'), lines.join(' '));
    }
  }
}

/** Adds bold, italic and links. */
export function addInline(parent: Element, text: string): void {
  const pattern = /\*\*(.+?)\*\*|\*([^*\s](?:[^*]*[^*\s])?)\*|\[([^\]]+)\]\(([^)\s]+)\)/g;
  let from = 0;
  for (const match of text.matchAll(pattern)) {
    parent.append(text.slice(from, match.index));
    from = match.index + match[0].length;
    const [, bold, italic, label, url] = match;
    if (bold !== undefined) addInline(add(parent, 'strong'), bold);
    else if (italic !== undefined) add(parent, 'em', '', italic);
    else addLink(parent, label!, url!);
  }
  parent.append(text.slice(from));
}
