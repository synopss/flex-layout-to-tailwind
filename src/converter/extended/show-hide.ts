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
import { isLiteral } from '../literals';
import { utilityName } from '../../util/tailwind';

const visibilityInput = /^(?:\[|bind-)?fx(?:Hide|Show)(?:\.|\]|$)/;
const displayInputs = ['fxShow', 'fxHide', 'fxLayout', 'fxLayoutAlign', ...gridContainers] as const;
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
  ) {
    return;
  }
  if (/(?:^|;)\s*all\s*:/i.test(normalizedStyle(style))) return 'manual';
  const declarations = normalizedStyle(style)
    .split(';')
    .filter(part => /^\s*display\s*:/i.test(part));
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

function expectedLayout(attrs: Element['attribs'], grid: boolean) {
  const expected = new Set<string>();
  if (!grid && ('fxLayout' in attrs || 'fxLayoutAlign' in attrs)) {
    const base = parseLayout((attrs.fxLayout ?? '').trim().replace(/\s+/g, ' '));
    expected.add(base.flex);
    expected.add(base.direction);
    if (base.wrap) expected.add(base.wrap);
  } else if (grid && gridContainers.some(name => name in attrs)) {
    const inline = Object.entries(attrs).find(([key, value]) =>
      /^(?:\[|bind-)?gdInline\]?$/.test(angularInput(key, value)),
    );
    if (!inline || (inline[0] === 'gdInline' && !inline[1].includes('{{'))) {
      expected.add(inline && decodedValue(inline[1]) !== 'false' ? 'inline-grid' : 'grid');
    }
  }

  return expected;
}

// Existing rules can win the cascade after Flex-Layout's inline styles are
// removed. Only deduplicate a static utility when it matches the base layout.
// Angular can remove even a matching utility through an individual binding.
export function hasLayoutConflict(element: Element, family: 'flex' | 'grid', visibility = false) {
  const attrs = element.attribs;
  const grid = family === 'grid';
  const align = Object.keys(attrs).some(key =>
    grid ? /^gdAlign(?:Rows|Columns)(?:\.|$)/.test(key) : /^fxLayoutAlign(?:\.|$)/.test(key),
  );
  const expected = expectedLayout(attrs, grid);

  function conflict(token: string, bound: boolean) {
    if (/\[(?:display|all):/i.test(token)) return true;
    if (align && /\[(?:justify-content|(?:align|place)-(?:items|content)):/i.test(token)) return true;
    if (align && grid && /\[justify-items:/i.test(token)) return true;
    if (grid ? /\[(?:grid[\w-]*|(?:row-|column-)?gap):/i.test(token) : /\[flex-(?:direction|flow|wrap):/i.test(token)) {
      return true;
    }
    const normalized = layoutUtility(element, token);
    const name = utilityName(normalized);
    if (align && /^(?:justify-(?!items-|self-)|items-|content-|place-(?:items|content)-)/.test(name)) return true;
    if (align && grid && name.startsWith('justify-items-')) return true;
    if (displayUtility.test(name)) {
      // Static visibility already restores a known display with !important.
      if (visibility && !bound) return false;
    } else if (grid) {
      return /^(?:grid-(?:cols|rows|flow)-|gap-)/.test(name);
    } else if (!/^flex-(?:(?:row|col|wrap)(?:-reverse)?|nowrap)$/.test(name)) return false;
    return bound || !expected.has(normalized);
  }

  return Object.entries(attrs).some(([key, value]) => {
    const input = angularInput(key, value);
    const name = unboundName(input);
    if (input === 'class') {
      // Check quoted branches but leave an open-ended class list for review.
      const classes = decodedValue(value);
      if (grid && classes.includes('{{')) return true;
      if (/(?:^|\s)\{\{[^'"`{}]+\}\}(?:\s|$)/.test(classes)) return true;
      return classes.split(/[\s'"`]+/).some(token => conflict(token, false));
    }
    if (input === 'style') {
      const style = normalizedStyle(value);
      if (
        style.includes('{{') ||
        /(?:^|;)\s*all\s*:/i.test(style) ||
        (!visibility && /(?:^|;)\s*display\s*:/i.test(style))
      ) {
        return true;
      }
      if (align && /(?:^|;)\s*(?:justify-content|(?:align|place)-(?:items|content))\s*:/i.test(style)) {
        return true;
      }
      if (align && grid && /(?:^|;)\s*justify-items\s*:/i.test(style)) return true;
      return grid
        ? /(?:^|;)\s*(?:grid[\w-]*|(?:row-|column-)?gap)\s*:/i.test(style)
        : /(?:^|;)\s*flex-(?:direction|wrap|flow)\s*:/i.test(style);
    }
    if (/^(?:hidden|ngClass|ngStyle)(?:\.|$)/.test(name)) return true;
    if (input === name && !value.includes('{{')) return false;
    if (name.startsWith('class.')) return conflict(name.slice(6), true);
    if (/^(?:className|(?:attr\.)?(?:hidden|class|style)|style\.(?:display|all))$/.test(name)) return true;
    if (align && /^style\.(?:justify-?content|(?:align|place)-?(?:items|content))$/i.test(name)) {
      return true;
    }
    if (align && grid && /^style\.justify-?items$/i.test(name)) return true;
    return grid
      ? /^style\.(?:grid|gap|(?:row|column)-?gap)/i.test(name)
      : /^style\.flex-?(?:direction|wrap|flow)$/i.test(name);
  });
}

export function needsManualDisplay(element: Element): boolean {
  const attrs = Object.entries(element.attribs).map(([name, value]) => [angularInput(name, value), value]);
  const inputs = attrs.filter(([name]) => visibilityInput.test(name));
  const inline = attrs.some(([name]) => /^(?:\[|bind-)?gdInline(?:\.|\]|$)/.test(name));
  if (inline && attrs.some(([name]) => /^(?:\[|bind-)?fxLayout/.test(name))) return true;
  const flex = attrs.some(([name]) => /^(?:\[|bind-)?fxLayout(?:Align)?(?:\.|\]|$)/.test(name));
  const grid = attrs.some(([name]) => isGridContainer(unboundName(name)));
  if (flex && (grid || hasLayoutConflict(element, 'flex', !!inputs.length))) return true;
  // gdInline owners run the same check in grouped conversion so unrelated
  // attributes can still migrate when that particular group is preserved.
  if (grid && !inline && hasLayoutConflict(element, 'grid', !!inputs.length)) return true;
  if (!inputs.length) return false;

  const groups = groupDirectives(element.attribs);
  if (flex && dependsOnInitialLayout(groups)) return true;
  const dynamic = inputs.some(([name, value]) => !name.startsWith('fx') || value.includes('{{'));
  // Avoid replacing just one of two inputs that control display.
  if (dynamic) {
    for (const group of groups.values()) {
      if (displayInputs.some(name => group[name] !== undefined && isLiteral(name, group[name]))) return true;
    }
  }
  return (
    originalDisplay(element) === 'manual' ||
    attrs.some(([key, value]) => {
      const name = unboundName(key);
      const bound = key !== name || value.includes('{{');
      if (isGridContainer(name)) return bound && !dynamic;
      if (name.startsWith('fxLayout')) return (bound && !dynamic) || /\binline\b/i.test(value);
      if (/^(?:hidden|ngClass|ngStyle)(?:\.|$)/.test(name)) return true;
      return bound && /^(?:attr\.)?(?:hidden|style(?:\.(?:display|all))?|className|class(?:\..+)?)$/.test(name);
    })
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
  if (
    !/^!{0,2}[\w$]+(?:\??\.[\w$]+|\(\))*(?:\s*(?:===?|!==?|[<>]=?)\s*(?:[\w$]+|'[^']*'|"[^"]*"))?$/.test(expression)
  ) {
    return;
  }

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
  const mode =
    group.fxLayout === undefined && current === 'flex' && baseDisplay === 'inline-flex'
      ? 'inline-flex'
      : current ?? baseDisplay ?? previousDisplay ?? '[display:revert]';

  // A normal utility cannot override an inline declaration. When showing,
  // keep the existing display unless a base hide or layout needs overriding.
  // Print can also match a width query that hides the element.
  if (!previousDisplay || hidden || current || baseDisplay || baseVisible === false || breakpoint === 'print') {
    const token = (previousDisplay ? '!' : '') + (hidden ? 'hidden' : mode);
    addClasses(element, classWithBreakpoint(token, breakpoint));
  }
  for (const name of ['fxShow', 'fxHide'] as const) {
    if (group[name] !== undefined) delete element.attribs[flexLayoutAttribute(name, breakpoint)];
  }
}
