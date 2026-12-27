import type { Element } from 'domhandler';
import { FLEX_LAYOUT_BREAKPOINTS } from '../util/breakpoint';
import { convertDependencies } from './bindings';
import { reconcileParents } from './parent-layout';
import { resolveGroups } from './responsive';
import { convertBoundVisibility, convertDisplay, needsManualDisplay, originalDisplay } from './extended/show-hide';
import { convertFxFlexAlignToTailwind } from './flex/flex-align/flex-align';
import { convertFxFlexFillToTailwind } from './flex/flex-fill/flex-fill';
import { convertFxFlexOffsetToTailwind } from './flex/flex-offset/flex-offset';
import { convertFxFlexOrderToTailwind } from './flex/flex-order/flex-order';
import { convertFxFlexToTailwind } from './flex/flex/flex';
import { convertFxLayoutAlignToTailwind } from './flex/layout-align/layout-align';
import { convertFxLayoutGapToTailwind, needsManualGap } from './flex/layout-gap/layout-gap';
import { convertFxLayoutToTailwind } from './flex/layout/layout';
import { convertGridItems } from './grid-items';
import { convertGrid } from './grid';

export function convertFile(elements: Element[]) {
  const originals = elements.map(element => ({ ...element.attribs }));
  const manual = new Set<Element>();
  for (const element of elements) {
    // Keep interdependent layout directives together so Angular still controls
    // display, order and offsets. The transformer reports their attributes.
    const parentRequiresReview = element.parent && 'attribs' in element.parent && manual.has(element.parent);
    if (parentRequiresReview || needsManualGap(element) || needsManualDisplay(element)) {
      manual.add(element);
      continue;
    }
    convertBoundVisibility(element);
    convertDependencies(element, convertLiterals);
    convertLiterals(element);
  }
  reconcileParents(elements, originals);
  return originals;
}

function convertLiterals(element: Element) {
  const previousDisplay = originalDisplay(element);
  const resolved = resolveGroups(element);
  if (!resolved) return;
  const { groups, layouts } = resolved;
  const base = groups.get(undefined) ?? {};

  for (const breakpoint of [undefined, ...FLEX_LAYOUT_BREAKPOINTS]) {
    // A parent direction change can require new size or offset classes
    // even when the child has no directive at this breakpoint.
    if (!groups.has(breakpoint) && !layouts.has(breakpoint)) continue;
    const group = groups.get(breakpoint) ?? {};
    const { fxLayoutAlign, fxLayout, fxFlexOrder, fxFlexAlign, fxFlexOffset } = group;

    convertDisplay(element, group, base, breakpoint, previousDisplay);
    if (fxLayoutAlign !== undefined) convertFxLayoutAlignToTailwind(element, fxLayoutAlign, breakpoint);
    if (fxLayout !== undefined) convertFxLayoutToTailwind(element, fxLayout, breakpoint, base.fxLayout);
    convertFxLayoutGapToTailwind(element, group, base, breakpoint);

    convertFxFlexToTailwind(element, group, base, breakpoint, layouts);
    if (group.fxFill !== undefined || group.fxFlexFill !== undefined) convertFxFlexFillToTailwind(element);
    if (fxFlexOrder !== undefined) convertFxFlexOrderToTailwind(element, fxFlexOrder, breakpoint);
    if (fxFlexAlign !== undefined) convertFxFlexAlignToTailwind(element, fxFlexAlign, breakpoint);
    convertFxFlexOffsetToTailwind(element, breakpoint, layouts, fxFlexOffset, base.fxFlexOffset);

    convertGrid(element, group, breakpoint);
    convertGridItems(element, group, breakpoint);
  }
}
