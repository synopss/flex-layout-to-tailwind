import type { Element } from 'domhandler';
import { classesWithBreakpoint, flexLayoutAttribute, FLEX_LAYOUT_BREAKPOINTS } from '../util/breakpoint';
import { DirectiveGroup, FLEX_LAYOUT_ATTRIBUTES } from '../util/flex-layout';
import { addClasses } from '../util/html';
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
import { gridClasses } from './grid';
import { isLiteral } from './literals';

function literals(group: DirectiveGroup): DirectiveGroup {
  const valid = { ...group };
  for (const name of FLEX_LAYOUT_ATTRIBUTES) {
    const value = group[name];
    if (value === undefined || isLiteral(name, value)) continue;
    delete valid[name];
    if (name === 'fxLayout') delete valid.fxLayoutGap;
  }
  return valid;
}

export function convertFile(elements: Element[]) {
  const originals = elements.map(element => ({ ...element.attribs }));
  const manual = new Set<Element>();
  for (const element of elements) {
    // Keep interdependent layout directives together so Angular still controls
    // display, order and offsets. The transformer reports their attributes.
    if (
      (element.parent && 'attribs' in element.parent && manual.has(element.parent)) ||
      needsManualGap(element) ||
      needsManualDisplay(element)
    ) {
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
  const original = groups.get(undefined) ?? {};
  const base = literals(original);

  for (const breakpoint of [undefined, ...FLEX_LAYOUT_BREAKPOINTS]) {
    const raw = groups.get(breakpoint);
    if (!raw && !layouts.has(breakpoint)) continue;
    const group = breakpoint ? literals(raw ?? {}) : base;
    const { fxLayoutAlign, fxLayout, fxFlexOrder, fxFlexAlign, fxFlexOffset } = group;
    if (raw?.fxLayout === undefined && original.fxLayout !== undefined && base.fxLayout === undefined) {
      delete group.fxLayoutGap;
    }

    convertDisplay(element, group, base, breakpoint, previousDisplay);
    if (fxLayoutAlign !== undefined) convertFxLayoutAlignToTailwind(element, fxLayoutAlign, breakpoint);
    if (fxLayout !== undefined) convertFxLayoutToTailwind(element, fxLayout, breakpoint, base.fxLayout);
    if (raw?.fxLayoutGap === group.fxLayoutGap) convertFxLayoutGapToTailwind(element, group, base, breakpoint);
    convertFxFlexToTailwind(element, group, base, breakpoint, layouts);
    if (
      (group.fxFill !== undefined || group.fxFlexFill !== undefined) &&
      raw?.fxFill === group.fxFill &&
      raw?.fxFlexFill === group.fxFlexFill
    ) {
      convertFxFlexFillToTailwind(element);
    }
    if (fxFlexOrder !== undefined) convertFxFlexOrderToTailwind(element, fxFlexOrder, breakpoint);
    if (fxFlexAlign !== undefined) convertFxFlexAlignToTailwind(element, fxFlexAlign, breakpoint);
    if (raw?.fxFlexOffset === fxFlexOffset) {
      convertFxFlexOffsetToTailwind(element, breakpoint, layouts, fxFlexOffset, base.fxFlexOffset);
    }
    for (const name of ['gdColumns', 'gdRows', 'gdGap'] as const) {
      const value = group[name];
      if (value === undefined) continue;
      const classes = gridClasses(name, value);
      if (classes) {
        addClasses(element, classesWithBreakpoint(classes, breakpoint));
        delete element.attribs[flexLayoutAttribute(name, breakpoint)];
      }
    }
  }
}
