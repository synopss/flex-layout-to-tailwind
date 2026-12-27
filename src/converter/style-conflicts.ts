import type { Element } from 'domhandler';
import {
  angularInput,
  unboundName,
  type DirectiveGroups,
  type FlexLayoutAttribute,
  gridItems,
} from '../util/flex-layout';
import { decodedValue, hasProjectedClasses, conflictUtility, normalizedStyle, styleProperties } from '../util/html';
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

type StyleRule = { css: RegExp; token: RegExp };

function conflicts(element: Element, rule: StyleRule) {
  function conflictsWithClass(token: string) {
    const utility = conflictUtility(element, token);
    return /(?:^|:)!?\[all:/i.test(utility) || rule.token.test(utility);
  }

  return Object.entries(element.attribs).some(([key, value]) => {
    if (key === '[class]' && hasProjectedClasses(element)) return false;
    const input = angularInput(key, value);
    const name = unboundName(input);
    if (input === 'style') {
      if (value.includes('{{')) return true;
      const style = normalizedStyle(value);
      if (/(?:^|;)\s*all\s*:/i.test(style)) return true;
      return styleProperties(style).some(property => rule.css.test(property.toLowerCase()));
    }
    if (/^(?:style$|attr\.style$|ngStyle(?:\.|$))/.test(name)) return true;
    if (name.startsWith('style.')) {
      const property = name.split('.')[1].replace(/[A-Z]/g, c => '-' + c.toLowerCase());
      return property === 'all' || rule.css.test(property);
    }
    if (name.startsWith('class.')) return conflictsWithClass(name.slice('class.'.length));
    if (!/^(?:class|ngClass)(?:\.|$)/.test(name)) return false;

    // Open-ended lists can introduce competing utilities at runtime.
    const classes = decodedValue(value);
    if (classes.includes('{{')) return true;
    const quotedLiteral = /^\s*(?:'[^'\\]*'|"[^"\\]*")\s*$/;
    if (input !== name && !quotedLiteral.test(classes)) return true;
    return classes.split(/[\s'"`]+/).some(conflictsWithClass);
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

  // Removing a directive from the conversion plan leaves it on the original tag.
  const aliases = [...groups.values()];
  function keepForReview(...directives: FlexLayoutAttribute[]) {
    for (const group of aliases) {
      for (const directive of directives) delete group[directive];
    }
  }

  const hasFill = names.some(name => /^(?:\[|bind-)?(?:fxFill|fxFlexFill)\]?$/.test(name));
  const hasOffset = aliases.some(group => group.fxFlexOffset !== undefined);
  if (hasOffset && (hasFill || hasSpacingConflict(element, 'margin'))) keepForReview('fxFlexOffset');

  const inputs = new Set(names.map(name => unboundName(name).split('.')[0]));
  // grid-area writes both axes, and both alignment directives write align-self.
  // Leave competing owners together even if only one is bound or responsive.
  if (inputs.has('gdArea') && (inputs.has('gdColumn') || inputs.has('gdRow'))) {
    keepForReview('gdArea', 'gdColumn', 'gdRow');
  }
  if (inputs.has('gdGridAlign') && inputs.has('fxFlexAlign')) {
    keepForReview('gdGridAlign', 'fxFlexAlign');
  }

  for (const name of ['fxFlexOrder', 'fxFlexAlign', ...gridItems] as const) {
    if (!aliases.some(group => group[name] !== undefined)) continue;
    if (conflicts(element, rules[name])) keepForReview(name);
  }

  const base = groups.get(undefined);
  // Sizing can clear fill's minimum dimensions, and fill can clear an
  // offset's margin. Preserve both owners even when one input is bound.
  if (!base || !hasFill) return;
  const hasSizingOrOffset = names.some(name => /^(?:\[|bind-)?fxFlex(?:Offset)?(?:\.|\]|$)/.test(name));
  if (hasSizingOrOffset || conflicts(element, rules.fxFill)) {
    delete base.fxFlexFill;
    delete base.fxFill;
  }
}
