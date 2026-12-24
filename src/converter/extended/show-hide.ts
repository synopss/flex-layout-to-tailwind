import type { Element } from 'domhandler';
import { Breakpoint, classWithBreakpoint, flexLayoutAttribute } from '../../util/breakpoint';
import { angularInput, type DirectiveGroup, groupDirectives } from '../../util/flex-layout';
import { addBinding, addClasses, layoutUtility } from '../../util/html';
import { validateFxLayoutValue } from '../flex/layout/layout';
import { isLiteral } from '../literals';

const visibilityInput = /^(?:\[|bind-)?fx(?:Hide|Show)(?:\.|\]|$)/;
const displayInputs = ['fxShow', 'fxHide', 'fxLayout', 'fxLayoutAlign', 'gdRows', 'gdColumns', 'gdGap'] as const;
export const displayUtility =
  /^(?:hidden|block|inline(?:-block|-flex|-grid|-table)?|flex|grid|flow-root|contents|list-item|table(?:-(?:cell|caption|row|column|(?:row|column|header|footer)-group))?)$/;

// Capture the original display before the first breakpoint adds any classes.
// A single static utility or inline declaration can be restored exactly.
// Leave competing variants, important declarations and unknown CSS untouched.
export function originalDisplay(element: Element): string | undefined {
  const { style = '', class: classes = '' } = element.attribs;
  if (
    (!style && !classes) ||
    !Object.entries(element.attribs).some(([key, value]) => visibilityInput.test(angularInput(key, value)))
  )
    return;
  const declarations = style.split(';').filter(part => /\bdisplay\s*:/i.test(part));
  let mode;
  for (const token of classes.split(/\s+/)) {
    if (token.includes('[display:')) return 'manual';
    const normalized = layoutUtility(element, token);
    const name = normalized.slice(normalized.lastIndexOf(':') + 1).replace(/^!|!$/g, '');
    if (!displayUtility.test(name)) continue;
    if (mode || normalized !== name) return 'manual';
    mode = name;
  }
  if (!declarations.length) return mode;
  const value = /^\s*display\s*:\s*([\w-]+)\s*$/i.exec(declarations[0])?.[1].toLowerCase();
  if (declarations.length !== 1 || !value || value === 'hidden') return 'manual';
  if (value === 'none') return 'hidden';
  return displayUtility.test(value) ? value : 'manual';
}

export function needsManualDisplay(element: Element): boolean {
  const attrs = Object.entries(element.attribs).map(([name, value]) => [angularInput(name, value), value]);
  if (
    attrs.some(([name]) => /^(?:\[|bind-)?gdInline(?:\.|\]|$)/.test(name)) &&
    attrs.some(([name]) => /^(?:\[|bind-)?fxLayout/.test(name))
  )
    return true;
  // A class property binding takes precedence over a static utility and
  // over a class map. Angular can therefore remove the projected display.
  if (
    attrs.some(([name]) => /^(?:\[|bind-)?(?:fxLayout|gd(?:Rows|Columns|Gap))/.test(name)) &&
    attrs.some(([name]) => {
      if (/^(?:\[|bind-)(?:attr\.class|className)\]?$/.test(name)) return true;
      const token = /^(?:\[|bind-)class\.(.+?)\]?$/.exec(name)?.[1];
      if (!token) return false;
      const normalized = layoutUtility(element, token);
      return displayUtility.test(normalized.slice(normalized.lastIndexOf(':') + 1).replace(/^!|!$/g, ''));
    })
  )
    return true;
  const inputs = attrs.filter(([name]) => visibilityInput.test(name));
  if (!inputs.length) return false;
  const dynamic = inputs.some(([name, value]) => !name.startsWith('fx') || value.includes('{{'));
  // Avoid replacing just one of two inputs that control display.
  if (dynamic) {
    for (const group of groupDirectives(element.attribs).values()) {
      if (displayInputs.some(name => group[name] !== undefined && isLiteral(name, group[name]))) return true;
    }
  }
  return (
    originalDisplay(element) === 'manual' ||
    attrs.some(([key, value]) => {
      const name = key.replace(/^(?:\[|bind-)|\]$/g, '');
      const bound = key !== name || value.includes('{{');
      if (/^(?:fxLayout|gd(?:Rows|Columns|Gap))/.test(name)) return (bound && !dynamic) || /\binline\b/i.test(value);
      if (/^(?:hidden|ngClass|ngStyle)(?:\.|$)/.test(name)) return true;
      return bound && /^(?:attr\.)?(?:hidden|style(?:\.display)?|class(?:\..+)?)$/.test(name);
    })
  );
}

// Only migrate a standalone visibility binding without a competing display input.
export function convertBoundVisibility(element: Element): void {
  let binding;
  for (const [key, value] of Object.entries(element.attribs)) {
    const name = angularInput(key, value);
    if (/^(?:\[|bind-)?(?:fxLayout|gd[A-Z])/.test(name)) return;
    if (!visibilityInput.test(name)) continue;
    if (binding || !/^(?:\[fx(?:Hide|Show)\]|bind-fx(?:Hide|Show))$/.test(name)) return;
    binding = { key, show: name.includes('Show'), expression: value.trim() };
  }
  if (!binding || originalDisplay(element)) return;
  const { key, show, expression } = binding;
  if (!/^!{0,2}[\w$]+(?:\??\.[\w$]+|\(\))*(?:\s*(?:===?|!==?|[<>]=?)\s*(?:[\w$]+|'[^']*'|"[^"]*"))?$/.test(expression))
    return;
  // A property may contain the string 'false' or the empty string. Preserve
  // Flex-Layout's coercion while evaluating each expression only once.
  const predicate = expression.startsWith('!') || /[=<>]/.test(expression);
  const falsy = `[false, 0, 'false', null, undefined].includes(${expression})`;
  const hidden = predicate ? (show ? `!(${expression})` : expression) : show ? falsy : '!' + falsy;
  addBinding(element, '[class.hidden]', hidden);
  delete element.attribs[key];
}

function visibility(group: DirectiveGroup) {
  if (group.fxShow !== undefined) return group.fxShow !== 'false';
  if (group.fxHide !== undefined) return group.fxHide === 'false';
}

function display(group: DirectiveGroup) {
  if (group.fxLayout !== undefined) {
    return validateFxLayoutValue(group.fxLayout).flex;
  }
  if (group.gdColumns !== undefined || group.gdRows !== undefined || group.gdGap !== undefined) return 'grid';
  if (group.fxLayoutAlign !== undefined) return 'flex';
}

// Layout, visibility and grid all set display. Emit at most one utility per
// range and restore the active layout when an element becomes visible.
export function convertDisplay(
  element: Element,
  group: DirectiveGroup,
  base: DirectiveGroup,
  breakpoint?: Breakpoint,
  previousDisplay?: string,
) {
  const visible = visibility(group);
  const current = display(group);
  if (!current && visible === undefined) return;
  const hidden = (visible ?? visibility(base)) === false;
  const mode =
    group.fxLayout === undefined && current === 'flex' && display(base) === 'inline-flex'
      ? 'inline-flex'
      : current ?? display(base) ?? previousDisplay ?? '[display:revert]';
  // A normal utility cannot override an inline declaration. When showing,
  // keep the existing display unless a base hide or layout needs overriding.
  if (!previousDisplay || hidden || current || display(base) || visibility(base) === false) {
    const token = (previousDisplay ? '!' : '') + (hidden ? 'hidden' : mode);
    addClasses(element, classWithBreakpoint(token, breakpoint));
  }
  for (const name of ['fxShow', 'fxHide'] as const) {
    if (group[name] !== undefined) delete element.attribs[flexLayoutAttribute(name, breakpoint)];
  }
}
