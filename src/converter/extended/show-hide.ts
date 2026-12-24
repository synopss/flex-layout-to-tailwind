import type { Element } from 'domhandler';
import { Breakpoint, classWithBreakpoint, flexLayoutAttribute } from '../../util/breakpoint';
import type { DirectiveGroup } from '../../util/flex-layout';
import { addClasses } from '../../util/html';
import { validateFxLayoutValue } from '../flex/layout/layout';

function visibility(group: DirectiveGroup) {
  if (group.fxShow !== undefined) return group.fxShow !== 'false';
  if (group.fxHide !== undefined) return group.fxHide === 'false';
}

function display(group: DirectiveGroup) {
  if (group.fxLayout !== undefined) {
    return validateFxLayoutValue(group.fxLayout).flex;
  }
  if (group.gdColumns !== undefined || group.gdRows !== undefined || group.gdGap !== undefined) return 'grid';
  if (group.fxLayoutAlign !== undefined || group.fxLayoutGap !== undefined) return 'flex';
}

// Layout, visibility and grid all set display. Emit at most one utility per
// range and restore the active layout when an element becomes visible.
export function convertDisplay(element: Element, group: DirectiveGroup, base: DirectiveGroup, breakpoint?: Breakpoint) {
  const visible = visibility(group);
  const current = display(group);
  if (!current && visible === undefined) return;
  const hidden = (visible ?? visibility(base)) === false;
  const mode =
    group.fxLayout === undefined && current === 'flex' && display(base) === 'inline-flex'
      ? 'inline-flex'
      : current ?? display(base) ?? 'block';
  addClasses(element, classWithBreakpoint(hidden ? 'hidden' : mode, breakpoint));
  for (const name of ['fxShow', 'fxHide'] as const) {
    if (group[name] !== undefined) delete element.attribs[flexLayoutAttribute(name, breakpoint)];
  }
}
