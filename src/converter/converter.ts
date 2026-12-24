import type { Element } from 'domhandler';
import { FLEX_LAYOUT_BREAKPOINTS } from '../util/breakpoint';
import { FlexLayoutAttribute, groupDirectives } from '../util/flex-layout';
import { convertFxHideToTailwind, convertFxShowToTailwind } from './extended/show-hide';
import { convertFxFlexAlignToTailwind } from './flex/flex-align/flex-align';
import { convertFxFlexFillToTailwind } from './flex/flex-fill/flex-fill';
import { convertFxFlexOffsetToTailwind } from './flex/flex-offset/flex-offset';
import { convertFxFlexOrderToTailwind } from './flex/flex-order/flex-order';
import { convertFxFlexToTailwind } from './flex/flex/flex';
import { convertFxLayoutAlignToTailwind } from './flex/layout-align/layout-align';
import { convertFxLayoutGapToTailwind } from './flex/layout-gap/layout-gap';
import { convertFxLayoutToTailwind } from './flex/layout/layout';
import { convertGrid } from './grid';
import { isLiteral } from './literals';

export function convertFile(elements: Element[]): void {
  for (const element of elements) {
    // Snapshot before converters remove attributes. Always emit base classes first.
    const groups = groupDirectives(element.attribs);
    if (!groups.size) continue;
    const base = groups.get(undefined);

    for (const breakpoint of [undefined, ...FLEX_LAYOUT_BREAKPOINTS]) {
      const group = groups.get(breakpoint);
      if (!group) continue;

      const valid = (name: FlexLayoutAttribute) => {
        const value = group[name];
        return value === undefined || isLiteral(name, value);
      };
      const { fxLayoutAlign, fxLayout, fxLayoutGap, fxFlex, fxFlexOrder, fxFlexAlign, fxFlexOffset, fxHide, fxShow } =
        group;

      if (fxLayoutAlign !== undefined && valid('fxLayoutAlign')) {
        convertFxLayoutAlignToTailwind(element, fxLayoutAlign, breakpoint);
      }
      if (fxLayout !== undefined && valid('fxLayout')) {
        convertFxLayoutToTailwind(element, fxLayout, breakpoint);
      }
      const layout = fxLayout ?? base?.fxLayout ?? '';
      if (fxLayoutGap !== undefined && valid('fxLayoutGap') && isLiteral('fxLayout', layout)) {
        convertFxLayoutGapToTailwind(element, layout, fxLayoutGap, breakpoint);
      }
      if (fxFlex !== undefined && valid('fxFlex')) {
        const grow = group.fxGrow ?? base?.fxGrow;
        const shrink = group.fxShrink ?? base?.fxShrink;
        if (
          (grow === undefined || isLiteral('fxGrow', grow)) &&
          (shrink === undefined || isLiteral('fxShrink', shrink))
        ) {
          convertFxFlexToTailwind(element, fxFlex, grow ?? '', shrink ?? '', breakpoint);
        }
      }
      if ((group.fxFill !== undefined || group.fxFlexFill !== undefined) && valid('fxFill') && valid('fxFlexFill')) {
        convertFxFlexFillToTailwind(element);
      }
      if (fxFlexOrder !== undefined && valid('fxFlexOrder')) {
        convertFxFlexOrderToTailwind(element, fxFlexOrder, breakpoint);
      }
      if (fxFlexAlign !== undefined && valid('fxFlexAlign')) {
        convertFxFlexAlignToTailwind(element, fxFlexAlign, breakpoint);
      }
      if (fxFlexOffset !== undefined && valid('fxFlexOffset')) {
        convertFxFlexOffsetToTailwind(element, fxFlexOffset, breakpoint);
      }
      for (const name of ['gdColumns', 'gdRows', 'gdGap'] as const) {
        const value = group[name];
        if (value !== undefined) convertGrid(element, name, value, breakpoint);
      }
      if (fxHide !== undefined && valid('fxHide')) {
        convertFxHideToTailwind(element, fxHide, breakpoint);
      }
      if (fxShow !== undefined && valid('fxShow')) {
        convertFxShowToTailwind(element, fxShow, breakpoint);
      }
    }
  }
}
