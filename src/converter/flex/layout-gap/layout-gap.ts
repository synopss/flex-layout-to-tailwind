import { type Element, isTag } from 'domhandler';
import { addClasses, layoutUtility } from '../../../util/html';
import { Breakpoint, classesWithBreakpoint, flexLayoutAttribute, SCREEN_ALIASES } from '../../../util/breakpoint';
import { toTailwindValue } from '../../../util/tailwind';
import { validateFxLayoutValue } from '../layout/layout';
import { angularInput, type DirectiveGroup, groupDirectives } from '../../../util/flex-layout';

const trailingMargin: Record<string, string> = {
  'flex-row': 'mr',
  'flex-row-reverse': 'ml',
  'flex-col': 'mb',
  'flex-col-reverse': 'mt',
};

function changesOrderOrVisibility(child: Element, name: string, value: string): boolean {
  if (name === 'style') return /\b(?:display|order)\s*:/i.test(value);
  const classBinding = /^(?:\[|bind-)class\.(.+?)\]?$/.exec(name);
  if (name === 'class' || classBinding) {
    const classes = classBinding ? [classBinding[1]] : value.split(/\s+/);
    return classes.some(token => /(?:^|:)!?(?:hidden!?|-?order-\S+)$/.test(layoutUtility(child, token)));
  }
  return /^(?:\[|bind-)?(?:hidden|attr\.hidden|style(?:\.(?:display|order))?|ngStyle|ngClass|class(?:\.hidden)?)\]?$/.test(
    name,
  );
}

function conflictsWithGap(child: Element, aliases: readonly string[], margins: boolean, reverse: boolean) {
  if (child.name === 'ng-container' || child.name === 'ng-template') return true;
  return Object.entries(child.attribs).some(([key, value]) => {
    const name = angularInput(key, value);
    const directive = /^(?:\[|bind-)?fx(Show|Hide|FlexOrder|FlexOffset)(?:\.([\w-]+))?\]?$/.exec(name);
    if (!directive) return margins && changesOrderOrVisibility(child, name, value);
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
  const attrs = Object.entries(element.attribs);
  const gaps = attrs.filter(([name]) => /^fxLayoutGap(?:\.|$)/.test(name));
  if (!gaps.length) return false;
  // Switching modes must also clear child padding and negative margins.
  const grids = gaps.filter(([, value]) => /\sgrid\s*$/.test(value));
  if (grids.length && grids.length !== gaps.length) return true;
  // A standalone gap does not turn an inline host into a flex container.
  if (
    /^(span|a|b|i|em|strong|small|label)$/i.test(element.name) &&
    !attrs.some(([name]) => /^fxLayout(?:Align)?(?:\.|$)/.test(name))
  )
    return true;
  if (!gaps.some(([, value]) => value.trim().endsWith('%'))) return false;
  if (
    attrs.some(
      ([name, value]) =>
        /^(?:\[|bind-)fxLayout(?:\.|\]|$)/.test(angularInput(name, value)) ||
        (/^fxLayout(?:\.|$)/.test(name) && value.includes('{{')),
    )
  )
    return true;
  const groups = groupDirectives(element.attribs);
  return Object.values(SCREEN_ALIASES).some(aliases => {
    const active: DirectiveGroup = { ...groups.get(undefined) };
    for (const alias of aliases) Object.assign(active, groups.get(alias));
    if (!active.fxLayoutGap?.endsWith('%')) return false;
    const margins = spacing(active.fxLayoutGap, active.fxLayout) !== 'gap-x';
    const reverse = /-reverse/i.test(active.fxLayout ?? '');
    if (!margins && !reverse) return false;
    return element.children.some(child => isTag(child) && conflictsWithGap(child, aliases, margins, reverse));
  });
}

function spacing(value: string, layout = '') {
  if (!value.endsWith('%')) return 'gap';
  // CSS percentage column gaps and Flex-Layout's margins both resolve against
  // width. Wrapped lines need the trailing margin even at the end of a line.
  const { direction, wrap } = validateFxLayoutValue(layout);
  if (direction.startsWith('flex-row') && (!wrap || wrap === 'flex-nowrap')) return 'gap-x';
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
    addClasses(element, classes(`-mr-${amount} -mb-${amount}`));
    for (const node of element.children) {
      if (isTag(node)) addClasses(node, classes(`pr-${amount} pb-${amount}`));
    }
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
