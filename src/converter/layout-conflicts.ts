import type { Element } from 'domhandler';
import { angularInput, gridContainers, unboundName } from '../util/flex-layout';
import { decodedValue, layoutUtility, normalizedStyle } from '../util/html';
import { utilityName } from '../util/tailwind';
import { parseLayout } from './flex/layout/layout';

export const displayUtility =
  /^(?:hidden|block|inline(?:-block|-flex|-grid|-table)?|flex|grid|flow-root|contents|list-item|table(?:-(?:cell|caption|row|column|(?:row|column|header|footer)-group))?)$/;

function expectedLayout(attrs: Element['attribs'], grid: boolean) {
  const expected = new Set<string>();
  if (!grid) {
    if (!('fxLayout' in attrs || 'fxLayoutAlign' in attrs)) return expected;
    const base = parseLayout((attrs.fxLayout ?? '').trim().replace(/\s+/g, ' '));
    expected.add(base.flex);
    expected.add(base.direction);
    if (base.wrap) expected.add(base.wrap);
    return expected;
  }

  if (!gridContainers.some(name => name in attrs)) return expected;
  const inline = Object.entries(attrs).find(([key, value]) =>
    /^(?:\[|bind-)?gdInline\]?$/.test(angularInput(key, value)),
  );
  // A runtime gdInline can switch display, so neither static class is safe.
  if (!inline) {
    expected.add('grid');
  } else if (inline[0] === 'gdInline' && !inline[1].includes('{{')) {
    expected.add(decodedValue(inline[1]) === 'false' ? 'grid' : 'inline-grid');
  }
  return expected;
}

// Existing rules can win the cascade after Flex-Layout's inline styles are
// removed. Only deduplicate a static utility when it matches the base layout.
// Angular can remove even a matching utility through an individual binding.
export function hasLayoutConflict(element: Element, family: 'flex' | 'grid', visibility = false) {
  const attrs = element.attribs;
  const grid = family === 'grid';
  const alignmentInput = grid ? /^gdAlign(?:Rows|Columns)(?:\.|$)/ : /^fxLayoutAlign(?:\.|$)/;
  const hasAlignment = Object.keys(attrs).some(key => alignmentInput.test(key));
  const expected = expectedLayout(attrs, grid);

  function hasInlineStyleConflict(style: string) {
    if (
      style.includes('{{') ||
      /(?:^|;)\s*all\s*:/i.test(style) ||
      (!visibility && /(?:^|;)\s*display\s*:/i.test(style))
    ) {
      return true;
    }
    if (hasAlignment && /(?:^|;)\s*(?:justify-content|(?:align|place)-(?:items|content))\s*:/i.test(style)) {
      return true;
    }
    if (hasAlignment && grid && /(?:^|;)\s*justify-items\s*:/i.test(style)) return true;
    return grid
      ? /(?:^|;)\s*(?:grid[\w-]*|(?:row-|column-)?gap)\s*:/i.test(style)
      : /(?:^|;)\s*flex-(?:direction|wrap|flow)\s*:/i.test(style);
  }

  function utilityConflict(token: string, bound: boolean) {
    if (/\[(?:display|all):/i.test(token)) return true;
    if (hasAlignment && /\[(?:justify-content|(?:align|place)-(?:items|content)):/i.test(token)) return true;
    if (hasAlignment && grid && /\[justify-items:/i.test(token)) return true;
    const layoutProperty = grid ? /\[(?:grid[\w-]*|(?:row-|column-)?gap):/i : /\[flex-(?:direction|flow|wrap):/i;
    if (layoutProperty.test(token)) return true;
    const normalized = layoutUtility(element, token);
    const name = utilityName(normalized);
    const alignmentUtility = /^(?:justify-(?!items-|self-)|items-|content-|place-(?:items|content)-)/;
    if (hasAlignment && alignmentUtility.test(name)) return true;
    if (hasAlignment && grid && name.startsWith('justify-items-')) return true;
    if (displayUtility.test(name)) {
      // Static visibility already restores a known display with !important.
      if (visibility && !bound) return false;
    } else if (grid) {
      return /^(?:grid-(?:cols|rows|flow)-|gap-)/.test(name);
    } else if (!/^flex-(?:(?:row|col|wrap)(?:-reverse)?|nowrap)$/.test(name)) return false;
    return bound || !expected.has(normalized);
  }

  function hasStyleBindingConflict(name: string) {
    if (/^(?:className|(?:attr\.)?(?:hidden|class|style)|style\.(?:display|all))$/.test(name)) return true;
    if (hasAlignment && /^style\.(?:justify-?content|(?:align|place)-?(?:items|content))$/i.test(name)) {
      return true;
    }
    if (hasAlignment && grid && /^style\.justify-?items$/i.test(name)) return true;
    return grid
      ? /^style\.(?:grid|gap|(?:row|column)-?gap)/i.test(name)
      : /^style\.flex-?(?:direction|wrap|flow)$/i.test(name);
  }

  return Object.entries(attrs).some(([key, value]) => {
    const input = angularInput(key, value);
    const name = unboundName(input);
    if (input === 'class') {
      // Check quoted branches but leave an open-ended class list for review.
      const classes = decodedValue(value);
      if (grid && classes.includes('{{')) return true;
      if (/(?:^|\s)\{\{[^'"`{}]+\}\}(?:\s|$)/.test(classes)) return true;
      return classes.split(/[\s'"`]+/).some(token => utilityConflict(token, false));
    }
    if (input === 'style') return hasInlineStyleConflict(normalizedStyle(value));
    if (/^(?:hidden|ngClass|ngStyle)(?:\.|$)/.test(name)) return true;
    if (input === name && !value.includes('{{')) return false;
    if (name.startsWith('class.')) return utilityConflict(name.slice('class.'.length), true);
    return hasStyleBindingConflict(name);
  });
}
