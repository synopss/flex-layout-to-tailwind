import { isTag } from 'domhandler';
import { DomUtils } from 'htmlparser2';
import { loadHtml } from '../src/util/html';
import { SCREEN_ALIASES } from '../src/util/breakpoint';

// Inject the CLI's actual screen ranges at build time.
declare const FLTT_SCREENS: Record<string, { min?: string; max?: string }>;

function activeScreens(width: number) {
  for (const [name, aliases] of Object.entries(SCREEN_ALIASES)) {
    const screen = FLTT_SCREENS[name];
    if (width >= parseInt(screen.min ?? '0') && width <= parseInt(screen.max ?? '5000')) return aliases;
  }
  return [];
}

type Attributes = Record<string, string>;

// Interpret a narrow set of layout properties. Never attach a supplied tag,
// class, URL, event, or style to the page, even in a detached element.
function layout(attrs: Attributes, screens: readonly string[]) {
  let direction = 'row';
  let order = 0;
  let hidden = false;
  let gap = 0;
  let percent = false;
  const utilities = (attrs.class ?? '').split(/\s+/);

  for (const screen of ['', ...screens]) {
    const suffix = screen && '.' + screen;
    const prefix = screen && screen + ':';
    for (const token of utilities) {
      if (!token.startsWith(prefix)) continue;
      const name = token.slice(prefix.length).replace(/^!/, '');
      if (name === 'hidden') hidden = true;
      if (
        ['block', 'inline', 'inline-block', 'inline-grid', '[display:revert]', 'flex', 'inline-flex', 'grid'].includes(
          name,
        )
      )
        hidden = false;
      if (/^flex-(row|col)(-reverse)?$/.test(name)) direction = name.slice(5).replace('col', 'column');
      if (/^gap-(?:x-)?/.test(name) && !name.startsWith('gap-y-')) percent = false;
      if (/^gap-x-\[\d+(?:\.\d+)?%\]$/.test(name)) {
        gap = parseFloat(name.slice(7));
        percent = true;
      }
      if (/^gap-\d+(\.\d+)?$/.test(name)) gap = Number(name.slice(4)) * 4;
      if (/^gap-\[\d+px\]$/.test(name)) gap = parseInt(name.slice(5));
      if (name === 'gap-px') gap = 1;
      if (/^-?order-\d+$/.test(name)) order = Number(name.replace('order-', ''));
      if (name === 'order-first') order = -9999;
      if (name === 'order-last') order = 9999;
      if (name === 'order-none') order = 0;
    }

    const layout = attrs['fxLayout' + suffix]?.split(' ')[0];
    if (layout && /^(row|column)(-reverse)?$/.test(layout)) direction = layout;
    const size = attrs['fxLayoutGap' + suffix];
    if (/^\d+(?:\.\d+)?(?:px|%)$/.test(size)) {
      gap = parseFloat(size);
      percent = size.endsWith('%');
    }
    const position = attrs['fxFlexOrder' + suffix];
    if (/^-?\d+$/.test(position)) order = Number(position);
    if ('fxHide' + suffix in attrs) hidden = attrs['fxHide' + suffix] !== 'false';
    if ('fxShow' + suffix in attrs) hidden = attrs['fxShow' + suffix] === 'false';
  }
  return { direction, order, hidden, gap, percent };
}

export function preview(panel: HTMLElement, html: string, width: number) {
  const root = loadHtml(html).children.find(isTag);
  const screens = activeScreens(width);
  const items = root?.children.filter(isTag);
  panel.replaceChildren();
  if (!root || !items?.length) {
    panel.textContent = 'Add a container with child elements to preview it.';
    return;
  }
  const container = layout(root.attribs, screens);
  if (container.hidden) {
    panel.textContent = 'Container hidden at this width';
    return;
  }
  const row = document.createElement('div');
  row.className = 'layout';
  row.style.flexDirection = container.direction;
  row.style.gap =
    container.percent && container.direction.startsWith('row')
      ? `min(40px, ${Math.min(100, container.gap)}%)`
      : Math.min(40, container.gap) + 'px';
  items.forEach((child, i) => {
    const { order, hidden } = layout(child.attribs, screens);
    if (hidden) return;
    const item = document.createElement('div');
    item.className = 'tile';
    item.dataset.color = String(i % 3);
    item.style.order = String(order);
    item.textContent = DomUtils.textContent(child).trim().slice(0, 60) || child.name;
    row.append(item);
  });
  if (row.children.length) panel.append(row);
  else panel.textContent = 'All items hidden at this width';
}
