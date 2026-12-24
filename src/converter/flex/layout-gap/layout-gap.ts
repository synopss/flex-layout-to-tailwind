import { type Element, isTag } from 'domhandler';
import { addClasses, decodedValue, layoutUtility, normalizedStyle, utility } from '../../../util/html';
import { Breakpoint, classesWithBreakpoint, flexLayoutAttribute, SCREEN_ALIASES } from '../../../util/breakpoint';
import { toTailwindValue } from '../../../util/tailwind';
import { validateFxLayoutValue } from '../layout/layout';
import { angularInput, type DirectiveGroup, groupDirectives } from '../../../util/flex-layout';
import { isLiteral } from '../../literals';

const trailingMargin: Record<string, string> = {
  'flex-row': 'mr',
  'flex-row-reverse': 'ml',
  'flex-col': 'mb',
  'flex-col-reverse': 'mt',
};

const spacingClass = {
  gap: /(?:^|:)!?(?:gap-\S+|\[(?:grid-)?(?:row-|column-)?gap:)/,
  margin: /(?:^|:)!?(?:-?m[xytrblse]?-\S+|\[margin(?:-[\w-]+)?:)/,
  padding: /(?:^|:)!?(?:p[xytrblse]?-\S+|\[padding(?:-[\w-]+)?:)/,
};
const orderOrVisibilityClass = /(?:^|:)!?(?:hidden!?$|-?order-\S+|\[(?:display|order):)/;

function classConflict(parent: Element, name: string, value: string, pattern: RegExp) {
  const binding = /^(?:\[|bind-)class\.(.+?)\]?$/.exec(name);
  if (name !== 'class' && !binding) {
    if (!/^(?:\[|bind-)?(?:attr\.class|ngClass|className|class)\]?$/.test(name)) return false;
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
    const normalized = layoutUtility(parent, token) || (utility(parent, token) === token ? token : '');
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
    const input = angularInput(key, value);
    // Angular's inline margins and grid padding can mask existing utilities.
    // Once removed, these utilities can compete with or add to the new spacing.
    if (classConflict(host, input, value, spacingClass[property])) return true;
    if (input === 'style') {
      if (value.includes('{{')) return true;
      return normalizedStyle(value)
        .split(';')
        .some(declaration => {
          const name = declaration.split(':', 1)[0].trim().toLowerCase();
          return property === 'gap'
            ? /^(?:grid-)?(?:row-|column-)?gap$/.test(name)
            : name === property || name.startsWith(property + '-');
        });
    }
    const name = input.replace(/^(?:\[|bind-)|\]$/g, '');
    if (/^(?:ngStyle|attr\.style|style)$/.test(name)) return true;
    if (property === 'gap') return /^style\.(?:grid-?)?(?:row-?|column-?)?gap(?:\.|$)/i.test(name);
    return name.toLowerCase().startsWith('style.' + property);
  });
}

// Grid padding and Angular's gap margins apply to the rendered children.
// Transparent containers can be nested and ngNonBindable still renders a tag.
function childSpacing(element: Element, property: 'margin' | 'padding') {
  const pending = element.children.slice();
  while (pending.length) {
    const child = pending.pop();
    if (!child || !isTag(child)) continue;
    if (child.name === 'ng-container' || child.name === 'ng-template') {
      for (const item of child.children) pending.push(item);
    } else if (hasSpacingConflict(child, property, element)) return true;
  }
  return false;
}

function changesOrderOrVisibility(parent: Element, name: string, value: string): boolean {
  if (name === 'style') return /\b(?:display|order)\s*:/i.test(normalizedStyle(value));
  if (name === 'class' && value.includes('{{')) return true;
  if (classConflict(parent, name, value, orderOrVisibilityClass)) return true;
  return /^(?:\[|bind-)?(?:hidden|attr\.(?:hidden|style)|style(?:\.(?:display|order))?|ngStyle)\]?$/.test(name);
}

function conflictsWithGap(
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
    if (breakpoint && !aliases.includes(breakpoint)) return false;
    return kind === 'FlexOffset' ? reverse : margins;
  });
}

// Flex-Layout sorts visible children before adding margins. Native column-gap
// follows visual order, but last-child cannot, and a reverse offset can occupy
// the same margin as the gap even if we switch to native spacing.
export function needsManualGap(element: Element): boolean {
  const names = Object.entries(element.attribs).map(([name, value]) => angularInput(name, value));
  const inputs = names.filter(name => /^(?:\[|bind-)?fxLayoutGap(?:\.|\]|$)/.test(name));
  if (!inputs.length) return false;
  const groups = groupDirectives(element.attribs);
  const gaps = [...groups.values()].flatMap(group => group.fxLayoutGap ?? []);
  if (gaps.length !== inputs.length || gaps.some(value => !isLiteral('fxLayoutGap', value))) return true;
  // Switching modes must also clear child padding and negative margins.
  const grids = gaps.filter(value => value.endsWith(' grid'));
  if (grids.length)
    return grids.length !== gaps.length || hasSpacingConflict(element, 'margin') || childSpacing(element, 'padding');
  if (childSpacing(element, 'margin')) return true;
  if (names.some(name => /^(?:\[|bind-)fxLayout(?:\.|\]|$)/.test(name))) return true;
  const nativeGapConflict = hasSpacingConflict(element, 'gap');
  return Object.values(SCREEN_ALIASES).some(aliases => {
    const active: DirectiveGroup = { ...groups.get(undefined) };
    for (const alias of aliases) Object.assign(active, groups.get(alias));
    if (active.fxLayoutGap === undefined) return false;
    // A gap alone does not establish a flex container, even on a block host.
    if (active.fxLayout === undefined) {
      if (active.fxLayoutAlign === undefined || !isLiteral('fxLayoutAlign', active.fxLayoutAlign)) return true;
    } else if (!isLiteral('fxLayout', active.fxLayout)) return true;
    const margins = !spacing(active.fxLayoutGap, active.fxLayout).startsWith('gap');
    if (!margins && nativeGapConflict) return true;
    const reverse = /-reverse/i.test(active.fxLayout ?? '');
    if (!margins && !reverse) return false;
    return element.children.some(child => isTag(child) && conflictsWithGap(element, child, aliases, margins, reverse));
  });
}

function spacing(value: string, layout = '') {
  // A native gap inserts extra space between wrapped lines. Preserve each
  // trailing margin, including the one on the last item of a non-final line.
  const { direction, wrap } = validateFxLayoutValue(layout);
  if (!wrap || wrap === 'flex-nowrap') {
    if (!value.endsWith('%')) return 'gap';
    if (direction.startsWith('flex-row')) return 'gap-x';
  }
  return `[&>*:not(:last-child)]:${trailingMargin[direction]}`;
}

function resetSpacing(initial: string | undefined, active: string) {
  if (!initial || initial === active) return '';
  // The gap shorthand already replaces column-gap. In the other direction
  // clear just row-gap so shorthand ordering cannot override the new value.
  if (initial === 'gap-x' && active === 'gap') return '';
  if (initial === 'gap' && active === 'gap-x') return 'gap-y-0';
  return initial + '-0';
}

export function convertFxLayoutGapToTailwind(
  element: Element,
  group: DirectiveGroup,
  base: DirectiveGroup,
  breakpoint?: Breakpoint,
): void {
  if (group.fxLayoutGap !== undefined) delete element.attribs[flexLayoutAttribute('fxLayoutGap', breakpoint)];
  const value = group.fxLayoutGap ?? base.fxLayoutGap;
  if (!value) return;
  const [size, grid] = value.split(' ');
  const amount = toTailwindValue(size);
  const classes = (tokens: string) => classesWithBreakpoint(tokens, breakpoint);
  if (grid) {
    if (group.fxLayoutGap === undefined) return;
    // Target rendered children even when ng-container disappears or
    // ngNonBindable prevents us from editing the child's attributes.
    addClasses(element, classes(`-mr-${amount} -mb-${amount} [&>*]:pr-${amount} [&>*]:pb-${amount}`));
  } else {
    // Percentage margins use the container's width even in a column. A CSS
    // gap would resolve against height instead. Clear the previous edge on a direction change.
    const active = spacing(size, group.fxLayout ?? base.fxLayout);
    const initial = base.fxLayoutGap && spacing(base.fxLayoutGap, base.fxLayout);
    const reset = resetSpacing(initial, active);
    if (group.fxLayoutGap === undefined && active === initial) return;
    addClasses(element, classes(`${reset} ${active}-${amount}`));
  }
}
