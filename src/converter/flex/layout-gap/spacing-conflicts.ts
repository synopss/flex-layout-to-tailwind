import { type Element, isTag, isText } from 'domhandler';
import { blockCondition, blockOpening, expressionEnd, letDeclaration } from '../../../util/expression';
import { angularInput, unboundName } from '../../../util/flex-layout';
import {
  conflictUtility,
  decodedValue,
  hasProjectedClasses,
  normalizedStyle,
  styleProperties,
} from '../../../util/html';
import { toTailwindValue } from '../../../util/tailwind';

const spacingClass = {
  gap: /(?:^|:)!?(?:gap-\S+|\[(?:grid-)?(?:row-|column-)?gap:)/,
  margin: /(?:^|:)!?(?:-?m(?:[xytrblse]|b[se])?-\S+|\[margin(?:-[\w-]+)?:)/,
  padding: /(?:^|:)!?(?:p(?:[xytrblse]|b[se])?-\S+|\[padding(?:-[\w-]+)?:)/,
};
const flexItemConflict =
  /(?:^|:)!?(?:(?:contents|absolute|fixed)!?$|\[display:(?:contents|var)\b|\[position:(?:absolute|fixed|var)\b)/;
const orderOrVisibilityClass = /(?:^|:)!?(?:hidden!?$|-?order-\S+|\[(?:display|order):)/;

function classConflict(parent: Element, name: string, value: string, pattern: RegExp) {
  const binding = /^(?:\[|bind-)class\.(.+?)\]?$/.exec(name);
  if (name !== 'class' && !binding) {
    if (!/^(?:\[|bind-)?(?:attr\.class|ngClass(?:\.[\w-]+)?|className|class)\]?$/.test(name)) return false;
    // A literal class list is inspectable. A runtime list may introduce spacing.
    if (/(?:attr\.class|className)/.test(name)) return true;
    if (!/^\s*(?:'[^']*'|"[^"]*")\s*$/.test(decodedValue(value))) return true;
  }
  if (name === 'class' && /(?:^|\s)\{\{[^'"`{}]+\}\}(?:\s|$)/.test(value)) return true;
  // Inspect quoted alternatives inside interpolations as well as static tokens.
  const tokens = binding ? [binding[1]] : decodedValue(value).split(/[\s'"`]+/);
  return tokens.some(token => {
    // The parent carries the prefix even for a skipped ngNonBindable child.
    // Tailwind 3 emits arbitrary properties without a configured prefix.
    const normalized = conflictUtility(parent, token);
    // A matching static grid padding is already covered by the parent selector.
    if (pattern === spacingClass.padding && name === 'class' && /^p[rb]-/.test(normalized)) {
      const base = parent.attribs.fxLayoutGap?.trim().split(/\s+/);
      if (base?.[1] === 'grid' && normalized.slice(3) === toTailwindValue(base[0])) return false;
    }
    return pattern.test(normalized);
  });
}

export function hasSpacingConflict(element: Element, property: keyof typeof spacingClass, host = element) {
  return Object.entries(element.attribs).some(([key, value]) => {
    if (key === '[class]' && hasProjectedClasses(element)) return false;
    const input = angularInput(key, value);
    // Angular's inline margins and grid padding can mask existing utilities.
    // Once removed, these utilities can compete with or add to the new spacing.
    if (classConflict(host, input, value, spacingClass[property])) return true;
    if (input === 'style') {
      if (value.includes('{{')) return true;
      return styleProperties(normalizedStyle(value)).some(rawName => {
        const name = rawName.toLowerCase();
        if (property === 'gap') return /^(?:grid-)?(?:row-|column-)?gap$/.test(name);
        return name === property || name.startsWith(property + '-');
      });
    }
    const name = unboundName(input);
    if (/^(?:ngStyle(?:\.[\w-]+)?|attr\.style|style)$/.test(name)) return true;
    if (property === 'gap') return /^style\.(?:grid-?)?(?:row-?|column-?)?gap(?:\.|$)/i.test(name);
    return name.toLowerCase().startsWith('style.' + property);
  });
}

// Flex-Layout counts visible elements, including absolute and fixed children.
// Native gaps skip those boxes and count each item inside display:contents.
function changesFlexItems(parent: Element, child: Element) {
  return Object.entries(child.attribs).some(([key, value]) => {
    const input = angularInput(key, value);
    if (input === 'style') {
      return /(?:^|;)\s*(?:display\s*:\s*(?:contents|var)|position\s*:\s*(?:absolute|fixed|var))\b/i.test(
        normalizedStyle(value),
      );
    }
    if (/^(?:\[|bind-)style\.(?:display|position)\]?$/.test(input)) return true;
    return classConflict(parent, input, value, flexItemConflict);
  });
}

// A child grid gap sets negative margins on its own host. Angular overwrites
// margins on that same element while a native gap would add to them.
function childGridGap(child: Element) {
  return Object.entries(child.attribs).some(([key, value]) => {
    const name = angularInput(key, value);
    if (!/^(?:\[|bind-)?fxLayoutGap(?:\.|\]|$)/.test(name)) return false;
    return !name.startsWith('fx') || value.includes('{{') || /\sgrid\s*$/.test(decodedValue(value));
  });
}

// Angular block headers and braces appear as text on either side of the
// elements they control. Only skip balanced syntax, never branch content.
function hasTextItems(element: Element) {
  const syntax = [/[\t\n\f\r ]+/.source, '}', blockOpening.source, blockCondition.source, letDeclaration.source];
  const token = new RegExp(syntax.join('|'), 'y');
  let depth = 0;
  for (const child of element.children) {
    if (!isText(child)) continue;
    const text = child.data;
    token.lastIndex = 0;
    while (token.lastIndex < text.length) {
      const opening = token.exec(text)?.[0];
      if (!opening) return true;
      if (opening === '}') {
        if (!depth) return true;
        depth--;
        continue;
      }
      if (!opening.startsWith('@')) continue;

      if (opening.endsWith('{')) {
        depth++;
        continue;
      }

      const declaration = opening.startsWith('@let');
      const end = expressionEnd(text, token.lastIndex, declaration ? ';' : ')');
      if (end === undefined) return true;
      token.lastIndex = end;
      if (declaration) continue;

      while (/\s/.test(text[token.lastIndex] ?? '')) token.lastIndex++;
      if (text[token.lastIndex++] !== '{') return true;
      depth++;
    }
  }
  return depth !== 0;
}

// Grid padding and Angular's gap margins apply to the rendered children.
// Transparent containers can be nested and ngNonBindable still renders a tag.
export function hasChildSpacingConflict(element: Element, property: 'margin' | 'padding', native = false) {
  if (native && hasTextItems(element)) return true;
  const pending = element.children.slice();
  while (pending.length) {
    const child = pending.pop();
    if (!child || !isTag(child)) continue;
    if (child.name === 'ng-container' || child.name === 'ng-template') {
      if (native && hasTextItems(child)) return true;
      for (const item of child.children) pending.push(item);
      continue;
    }
    if (hasSpacingConflict(child, property, element)) return true;
    if (property === 'margin' && childGridGap(child)) return true;
    if (native && changesFlexItems(element, child)) return true;
  }
  return false;
}

function changesOrderOrVisibility(parent: Element, name: string, value: string): boolean {
  if (name === 'style') return /\b(?:display|order)\s*:/i.test(normalizedStyle(value));
  if (name === 'class' && value.includes('{{')) return true;
  if (classConflict(parent, name, value, orderOrVisibilityClass)) return true;
  return /^(?:\[|bind-)?(?:hidden|attr\.(?:hidden|style)|style(?:\.(?:display|order))?|ngStyle(?:\.[\w-]+)?)\]?$/.test(
    name,
  );
}

export function conflictsWithGap(
  parent: Element,
  child: Element,
  aliases: readonly string[],
  margins: boolean,
  reverse: boolean,
) {
  if (child.name === 'ng-container' || child.name === 'ng-template') return true;
  return Object.entries(child.attribs).some(([key, value]) => {
    const name = angularInput(key, value);
    const directive = /^(?:\[|bind-)?fx(Show|Hide|FlexOrder|FlexOffset)(?:\.([\w-]+))?\]?$/.exec(name);
    if (!directive) return margins && changesOrderOrVisibility(parent, name, value);
    const [, kind, breakpoint] = directive;
    // A reverse margin reset can also override an offset in a different range.
    if (kind === 'FlexOffset' && reverse && margins) return true;
    // A print query can coincide with any width-based margin selector.
    if (breakpoint && breakpoint !== 'print' && !aliases.includes(breakpoint)) return false;
    return kind === 'FlexOffset' ? reverse : margins;
  });
}
