import type { Element } from 'domhandler';
import { angularInput, unboundName, type DirectiveGroups, gridItems } from '../util/flex-layout';
import { decodedValue, hasProjectedClasses, conflictUtility, normalizedStyle } from '../util/html';
import { hasSpacingConflict } from './flex/layout-gap/spacing-conflicts';

// Flex-Layout writes inline properties. Existing styles can win again when
// those properties move to a utility. Keep all aliases of the affected input.
const rules = {
  fxFlexOrder: { css: /^order$/, token: /(?:^|:)!?(?:-?order-|\[order:)/ },
  fxFlexAlign: { css: /^(?:align|place)-self$/, token: /(?:^|:)!?(?:(?:place-)?self-|\[(?:align|place)-self:)/ },
  gdArea: {
    css: /^grid-(?:area|(?:column|row)(?:-start|-end)?)$/,
    token: /(?:^|:)!?(?:-?(?:col|row)-|\[grid-(?:area|(?:column|row)(?:-start|-end)?):)/,
  },
  gdColumn: {
    css: /^grid-(?:area|column(?:-start|-end)?)$/,
    token: /(?:^|:)!?(?:-?col-|\[grid-(?:area|column(?:-start|-end)?):)/,
  },
  gdRow: {
    css: /^grid-(?:area|row(?:-start|-end)?)$/,
    token: /(?:^|:)!?(?:-?row-|\[grid-(?:area|row(?:-start|-end)?):)/,
  },
  gdGridAlign: {
    css: /^(?:align|justify|place)-self$/,
    token: /(?:^|:)!?(?:(?:(?:justify|place)-)?self-|\[(?:align|justify|place)-self:)/,
  },
  fxFill: {
    // Angular clears the inline margin shorthand when applying fill.
    css: /^(?:(?:min-)?(?:width|height|inline-size|block-size)|margin(?:-[\w-]+)?)$/,
    // Tailwind's inline sizing utilities share their prefix with display utilities.
    token:
      /(?:^|:)!?(?:(?:min-)?(?:[wh]-|block-|inline-(?!(?:block|flex|grid|table)!?$))|size-|\[(?:min-)?(?:width|height|inline-size|block-size):)/,
  },
};

function conflicts(element: Element, rule: (typeof rules)[keyof typeof rules]) {
  return Object.entries(element.attribs).some(([key, value]) => {
    if (key === '[class]' && hasProjectedClasses(element)) return false;
    const input = angularInput(key, value);
    const name = unboundName(input);
    if (input === 'style') {
      return (
        value.includes('{{') ||
        /(?:^|;)\s*all\s*:/i.test(normalizedStyle(value)) ||
        normalizedStyle(value)
          .split(';')
          .some(part => rule.css.test(part.split(':', 1)[0].trim().toLowerCase()))
      );
    }
    if (/^(?:style$|attr\.style$|ngStyle(?:\.|$))/.test(name)) return true;
    if (name.startsWith('style.')) {
      const property = name.split('.')[1].replace(/[A-Z]/g, c => '-' + c.toLowerCase());
      return property === 'all' || rule.css.test(property);
    }
    if (!/^(?:class|ngClass)(?:\.|$)/.test(name)) return false;
    const classes = decodedValue(value);
    // Open-ended lists can introduce competing utilities at runtime.
    if (!name.startsWith('class.')) {
      if (classes.includes('{{')) return true;
      if (input !== name && !/^\s*(?:'[^'\\]*'|"[^"\\]*")\s*$/.test(classes)) return true;
    }
    const tokens = name.startsWith('class.') ? [name.slice(6)] : classes.split(/[\s'"`]+/);
    return tokens.some(token => {
      const utility = conflictUtility(element, token);
      return /(?:^|:)!?\[all:/i.test(utility) || rule.token.test(utility);
    });
  });
}

export function preserveStyleConflicts(element: Element, groups: DirectiveGroups) {
  if (!groups.size) return;
  const names = Object.entries(element.attribs).map(([key, value]) => angularInput(key, value));

  // Unlike Angular's [class] map, these replace the entire class attribute.
  if (names.some(name => /^(?:\[|bind-)(?:className|attr\.class)\]?$/.test(name))) {
    groups.clear();
    return;
  }

  const all = [...groups.values()];
  const fill = names.some(name => /^(?:\[|bind-)?(?:fxFill|fxFlexFill)\]?$/.test(name));
  if (all.some(group => group.fxFlexOffset !== undefined) && (fill || hasSpacingConflict(element, 'margin'))) {
    for (const group of all) delete group.fxFlexOffset;
  }
  const inputs = new Set(names.map(name => unboundName(name).split('.')[0]));
  // grid-area writes both axes, and both alignment directives write align-self.
  // Leave competing owners together even if only one is bound or responsive.
  if (inputs.has('gdArea') && (inputs.has('gdColumn') || inputs.has('gdRow'))) {
    for (const group of all) {
      delete group.gdArea;
      delete group.gdColumn;
      delete group.gdRow;
    }
  }
  if (inputs.has('gdGridAlign') && inputs.has('fxFlexAlign')) {
    for (const group of all) {
      delete group.gdGridAlign;
      delete group.fxFlexAlign;
    }
  }
  for (const name of ['fxFlexOrder', 'fxFlexAlign', ...gridItems] as const) {
    if (all.some(group => group[name] !== undefined) && conflicts(element, rules[name])) {
      for (const group of all) delete group[name];
    }
  }
  const base = groups.get(undefined);
  // Sizing can clear fill's minimum dimensions, and fill can clear an
  // offset's margin. Preserve both owners even when one input is bound.
  if (
    base &&
    fill &&
    (names.some(name => /^(?:\[|bind-)?fxFlex(?:Offset)?(?:\.|\]|$)/.test(name)) || conflicts(element, rules.fxFill))
  ) {
    delete base.fxFlexFill;
    delete base.fxFill;
  }
}
