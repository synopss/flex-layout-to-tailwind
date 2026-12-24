import { type Element, isTag } from 'domhandler';
import { addClasses, layoutUtility } from '../../../util/html';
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

function hasInlineSpacing(element: Element, property: 'margin' | 'padding' | 'gap') {
  return Object.entries(element.attribs).some(([key, value]) => {
    const input = angularInput(key, value);
    if (input === 'style') {
      if (value.includes('{{')) return true;
      return value.split(';').some(declaration => {
        const name = declaration.split(':', 1)[0].trim().toLowerCase();
        return property === 'gap'
          ? /^(?:row-|column-)?gap$/.test(name)
          : name === property || name.startsWith(property + '-');
      });
    }
    const name = input.replace(/^(?:\[|bind-)|\]$/g, '');
    if (/^(?:ngStyle|attr\.style|style)$/.test(name)) return true;
    if (property === 'gap') return /^style\.(?:row-?|column-?)?gap(?:\.|$)/i.test(name);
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
    } else if (hasInlineSpacing(child, property)) return true;
  }
  return false;
}

function changesOrderOrVisibility(parent: Element, name: string, value: string): boolean {
  if (name === 'style') return /\b(?:display|order)\s*:/i.test(value);
  const classBinding = /^(?:\[|bind-)class\.(.+?)\]?$/.exec(name);
  if (name === 'class' || classBinding) {
    if (name === 'class' && value.includes('{{')) return true;
    const classes = classBinding ? [classBinding[1]] : value.split(/\s+/);
    // The parent carries the prefix even for a skipped ngNonBindable child.
    return classes.some(token => /(?:^|:)!?(?:hidden!?|-?order-\S+)$/.test(layoutUtility(parent, token)));
  }
  return /^(?:\[|bind-)?(?:hidden|attr\.(?:hidden|class|style)|style(?:\.(?:display|order))?|ngStyle|ngClass|class(?:\.hidden)?)\]?$/.test(
    name,
  );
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
    return grids.length !== gaps.length || hasInlineSpacing(element, 'margin') || childSpacing(element, 'padding');
  if (childSpacing(element, 'margin')) return true;
  if (names.some(name => /^(?:\[|bind-)fxLayout(?:\.|\]|$)/.test(name))) return true;
  return Object.values(SCREEN_ALIASES).some(aliases => {
    const active: DirectiveGroup = { ...groups.get(undefined) };
    for (const alias of aliases) Object.assign(active, groups.get(alias));
    if (active.fxLayoutGap === undefined) return false;
    // A gap alone does not establish a flex container, even on a block host.
    if (active.fxLayout === undefined) {
      if (active.fxLayoutAlign === undefined || !isLiteral('fxLayoutAlign', active.fxLayoutAlign)) return true;
    } else if (!isLiteral('fxLayout', active.fxLayout)) return true;
    const margins = !spacing(active.fxLayoutGap, active.fxLayout).startsWith('gap');
    if (!margins && hasInlineSpacing(element, 'gap')) return true;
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
