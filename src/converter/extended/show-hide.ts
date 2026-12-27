import type { Element } from 'domhandler';
import { Breakpoint, classWithBreakpoint, flexLayoutAttribute, SCREEN_ALIASES } from '../../util/breakpoint';
import {
  angularInput,
  unboundName,
  type DirectiveGroup,
  type DirectiveGroups,
  gridContainers,
  isGridContainer,
  isGridItem,
  groupDirectives,
} from '../../util/flex-layout';
import { addBinding, addClasses, decodedValue, layoutUtility, normalizedStyle } from '../../util/html';
import { parseLayout } from '../flex/layout/layout';
import { displayUtility, hasLayoutConflict } from '../layout-conflicts';
import { isLiteral } from '../literals';
import { utilityName } from '../../util/tailwind';

export { displayUtility, hasLayoutConflict };

const visibilityInput = /^(?:\[|bind-)?fx(?:Hide|Show)(?:\.|\]|$)/;
const displayInputs = ['fxShow', 'fxHide', 'fxLayout', 'fxLayoutAlign', ...gridContainers] as const;

// Capture the original display before the first breakpoint adds any classes.
// A single static utility or inline declaration can be restored exactly.
// Leave competing variants, important declarations and unknown CSS untouched.
export function originalDisplay(element: Element): string | undefined {
  const { style = '', class: classes = '' } = element.attribs;
  if (!style && !classes) return;
  const hasVisibility = Object.entries(element.attribs).some(([key, value]) =>
    visibilityInput.test(angularInput(key, value)),
  );
  if (!hasVisibility) return;

  const inlineStyle = normalizedStyle(style);
  if (/(?:^|;)\s*all\s*:/i.test(inlineStyle)) return 'manual';
  const declarations = inlineStyle.split(';').filter(part => /^\s*display\s*:/i.test(part));
  let mode;
  for (const token of decodedValue(classes).split(/\s+/)) {
    if (/\[(?:display|all):/i.test(token)) return 'manual';
    const normalized = layoutUtility(element, token);
    const name = utilityName(normalized);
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
  const visibilityAttributes = attrs.filter(([name]) => visibilityInput.test(name));
  const hasVisibility = visibilityAttributes.length > 0;
  const inline = attrs.some(([name]) => /^(?:\[|bind-)?gdInline(?:\.|\]|$)/.test(name));
  if (inline && attrs.some(([name]) => /^(?:\[|bind-)?fxLayout/.test(name))) return true;
  const flex = attrs.some(([name]) => /^(?:\[|bind-)?fxLayout(?:Align)?(?:\.|\]|$)/.test(name));
  const grid = attrs.some(([name]) => isGridContainer(unboundName(name)));
  if (flex && (grid || hasLayoutConflict(element, 'flex', hasVisibility))) return true;
  // gdInline owners run the same check in grouped conversion so unrelated
  // attributes can still migrate when that particular group is preserved.
  if (grid && !inline && hasLayoutConflict(element, 'grid', hasVisibility)) return true;
  if (!hasVisibility) return false;

  const groups = groupDirectives(element.attribs);
  if (flex && dependsOnInitialLayout(groups)) return true;
  const dynamic = visibilityAttributes.some(([name, value]) => !name.startsWith('fx') || value.includes('{{'));
  // Avoid replacing just one of two inputs that control display.
  if (dynamic) {
    for (const group of groups.values()) {
      if (displayInputs.some(name => group[name] !== undefined && isLiteral(name, group[name]))) return true;
    }
  }
  if (originalDisplay(element) === 'manual') return true;
  return attrs.some(([key, value]) => competesWithVisibility(key, value, dynamic));
}

function competesWithVisibility(key: string, value: string, dynamicVisibility: boolean) {
  const name = unboundName(key);
  const bound = key !== name || value.includes('{{');
  if (isGridContainer(name)) return bound && !dynamicVisibility;
  if (name.startsWith('fxLayout')) return (bound && !dynamicVisibility) || /\binline\b/i.test(value);
  if (/^(?:hidden|ngClass|ngStyle)(?:\.|$)/.test(name)) return true;
  return bound && /^(?:attr\.)?(?:hidden|style(?:\.(?:display|all))?|className|class(?:\..+)?)$/.test(name);
}

// Accept a property, zero-argument call or simple comparison such as
// "user?.active" or "count() > 0". Compound expressions and pipes need review.
function isSupportedVisibilityExpression(expression: string) {
  return /^!{0,2}[\w$]+(?:\??\.[\w$]+|\(\))*(?:\s*(?:===?|!==?|[<>]=?)\s*(?:[\w$]+|'[^']*'|"[^"]*"))?$/.test(
    expression,
  );
}

// Only migrate a standalone visibility binding without a competing display input.
export function convertBoundVisibility(element: Element): void {
  let binding;
  for (const [key, value] of Object.entries(element.attribs)) {
    const name = angularInput(key, value);
    if (/^(?:\[|bind-)?(?:fxLayout|gd[A-Z])/.test(name) && !isGridItem(name)) return;
    if (!visibilityInput.test(name)) continue;
    if (binding || !/^(?:\[fx(?:Hide|Show)\]|bind-fx(?:Hide|Show))$/.test(name)) return;
    binding = { key, show: name.includes('Show'), expression: value.trim() };
  }
  if (!binding || originalDisplay(element)) return;
  const { key, show, expression } = binding;
  if (!isSupportedVisibilityExpression(expression)) return;

  addBinding(element, '[class.hidden]', hiddenExpression(expression, show));
  delete element.attribs[key];
}

function hiddenExpression(expression: string, show: boolean) {
  // Boolean expressions only need negation for fxShow.
  if (expression.startsWith('!') || /[=<>]/.test(expression)) {
    return show ? `!(${expression})` : expression;
  }

  // A property may contain the string 'false' or the empty string. Preserve
  // Flex-Layout's coercion while evaluating the expression only once.
  const falsy = `[false, 0, 'false', null, undefined].includes(${expression})`;
  return show ? falsy : '!' + falsy;
}

function visibility(group: DirectiveGroup) {
  if (group.fxShow !== undefined) return group.fxShow !== 'false';
  if (group.fxHide !== undefined) return group.fxHide === 'false';
}

// ShowHideDirective captures the initial display. A responsive-only flex
// layout can therefore restore flex outside its own range, even in print.
function dependsOnInitialLayout(groups: DirectiveGroups) {
  const base = groups.get(undefined) ?? {};
  if (base.fxLayout !== undefined || base.fxLayoutAlign !== undefined) return false;
  for (const aliases of [...Object.values(SCREEN_ALIASES), ['print'] as const]) {
    let visible = visibility(base) ?? true;
    let layout = false;
    for (const alias of aliases) {
      const group = groups.get(alias);
      if (!group) continue;
      visible = visibility(group) ?? visible;
      layout ||= group.fxLayout !== undefined || group.fxLayoutAlign !== undefined;
    }
    if (!layout && visible) return true;
  }
  return false;
}

function display(group: DirectiveGroup) {
  if (group.fxLayout !== undefined) {
    return parseLayout(group.fxLayout).flex;
  }
  if (gridContainers.some(name => group[name] !== undefined)) return 'grid';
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
  const baseDisplay = display(base);
  const baseVisible = visibility(base);
  const hidden = (visible ?? baseVisible) === false;
  const inheritsInlineFlex = group.fxLayout === undefined && current === 'flex' && baseDisplay === 'inline-flex';
  const mode = inheritsInlineFlex ? 'inline-flex' : current ?? baseDisplay ?? previousDisplay ?? '[display:revert]';

  // A normal utility cannot override an inline declaration. When showing,
  // keep the existing display unless a base hide or layout needs overriding.
  // Print can also match a width query that hides the element.
  const restoringLayout = !!current || !!baseDisplay || baseVisible === false;
  const canKeepDisplay = !!previousDisplay && !hidden && !restoringLayout && breakpoint !== 'print';
  if (!canKeepDisplay) {
    const token = (previousDisplay ? '!' : '') + (hidden ? 'hidden' : mode);
    addClasses(element, classWithBreakpoint(token, breakpoint));
  }
  for (const name of ['fxShow', 'fxHide'] as const) {
    if (group[name] !== undefined) delete element.attribs[flexLayoutAttribute(name, breakpoint)];
  }
}
