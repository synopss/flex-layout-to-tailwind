import type { Element } from 'domhandler';
import { angularInput, type DirectiveGroups } from '../util/flex-layout';
import { decodedValue, layoutUtility, normalizedStyle, utility } from '../util/html';
import { hasSpacingConflict } from './flex/layout-gap/layout-gap';

// Flex-Layout writes inline properties. Existing styles can win again when
// those properties move to a utility. Keep all aliases of the affected input.
const rules = {
  fxFlexOrder: { css: /^order$/, token: /(?:^|:)!?(?:-?order-|\[order:)/ },
  fxFlexAlign: { css: /^(?:align|place)-self$/, token: /(?:^|:)!?(?:(?:place-)?self-|\[(?:align|place)-self:)/ },
  fxFill: {
    css: /^(?:min-)?(?:width|height|inline-size|block-size)$/,
    token: /(?:^|:)!?(?:(?:min-)?[wh]-|size-|\[(?:min-)?(?:width|height|inline-size|block-size):)/,
  },
};

function conflicts(element: Element, rule: (typeof rules)[keyof typeof rules]) {
  return Object.entries(element.attribs).some(([key, value]) => {
    const input = angularInput(key, value);
    const name = input.replace(/^(?:\[|bind-)|\]$/g, '');
    if (input === 'style') {
      return (
        value.includes('{{') ||
        normalizedStyle(value)
          .split(';')
          .some(part => rule.css.test(part.split(':', 1)[0].trim().toLowerCase()))
      );
    }
    if (/^(?:style|attr\.style|ngStyle)$/.test(name)) return true;
    if (name.startsWith('style.')) {
      const property = name.split('.')[1].replace(/[A-Z]/g, c => '-' + c.toLowerCase());
      return rule.css.test(property);
    }
    if (!/^(?:class(?:\.|$)|ngClass$)/.test(name)) return false;
    const tokens = name.startsWith('class.') ? [name.slice(6)] : decodedValue(value).split(/[\s'"`]+/);
    return tokens.some(token =>
      rule.token.test(layoutUtility(element, token) || (utility(element, token) === token ? token : '')),
    );
  });
}

export function preserveStyleConflicts(element: Element, groups: DirectiveGroups) {
  if (!groups.size) return;
  // Unlike Angular's [class] map, these replace the entire class attribute.
  if (
    Object.entries(element.attribs).some(([key, value]) =>
      /^(?:\[|bind-)(?:className|attr\.class)\]?$/.test(angularInput(key, value)),
    )
  ) {
    groups.clear();
    return;
  }
  const all = [...groups.values()];
  if (all.some(group => group.fxFlexOffset !== undefined) && hasSpacingConflict(element, 'margin')) {
    for (const group of all) delete group.fxFlexOffset;
  }
  for (const name of ['fxFlexOrder', 'fxFlexAlign'] as const) {
    if (all.some(group => group[name] !== undefined) && conflicts(element, rules[name])) {
      for (const group of all) delete group[name];
    }
  }
  const base = groups.get(undefined);
  if (base && (base.fxFill !== undefined || base.fxFlexFill !== undefined) && conflicts(element, rules.fxFill)) {
    delete base.fxFlexFill;
    delete base.fxFill;
  }
}
