import { gridItemClasses } from './grid-items';
import { gridClasses } from './grid';
import { FlexLayoutAttribute } from '../util/flex-layout';
import { isArbitraryValue } from '../util/tailwind';

const number = /^\d+(?:\.\d+)?$/;
const alignment = /^(?:(?:flex-)?(?:start|end)|center|space-around|space-between)$/;

function isBasis(value: string) {
  return value === 'auto' || number.test(value) || isArbitraryValue(value);
}

// Older converters default unknown input to a valid-looking utility. Keep
// ambiguous directives intact instead of silently discarding their meaning.
export function isLiteral(name: FlexLayoutAttribute, value: string): boolean {
  const tokens = value.split(' ');
  switch (name) {
    case 'fxLayout':
      return !value || /^(?:row|column)(?:-reverse)?(?: (?:wrap|wrap-reverse|nowrap))?(?: inline)?$/i.test(value);
    case 'fxLayoutAlign':
      return (
        !value ||
        (tokens.length <= 2 &&
          (alignment.test(tokens[0]) || tokens[0] === 'space-evenly') &&
          (!tokens[1] || alignment.test(tokens[1]) || ['stretch', 'baseline'].includes(tokens[1])))
      );
    case 'fxLayoutGap':
      return (
        !value ||
        (tokens.length <= 2 &&
          (tokens[0] === '0' || isArbitraryValue(tokens[0])) &&
          (!tokens[1] || tokens[1] === 'grid'))
      );
    case 'fxFlex':
      return (
        !value ||
        /^(?:grow|nogrow|noshrink|initial|none)$/.test(value) ||
        isBasis(value) ||
        (tokens.length === 3 && number.test(tokens[0]) && number.test(tokens[1]) && isBasis(tokens[2]))
      );
    case 'fxGrow':
    case 'fxShrink':
      return number.test(value);
    case 'fxFlexOffset':
      return !value || number.test(value) || isArbitraryValue(value);
    case 'fxFlexOrder':
      return !value || (/^-?\d+$/.test(value) && Number.isSafeInteger(Number(value)));
    case 'fxFlexAlign':
      return !value || /^(?:auto|start|end|center|stretch|baseline)$/.test(value);
    case 'fxFlexFill':
    case 'fxFill':
      return !value || value === 'true';
    case 'fxHide':
    case 'fxShow':
      return !value || value === 'false' || value === 'true';
    case 'gdArea':
    case 'gdColumn':
    case 'gdRow':
    case 'gdGridAlign':
      return !!gridItemClasses(name, value);
    case 'gdColumns':
    case 'gdRows':
    case 'gdGap':
    case 'gdAlignColumns':
    case 'gdAlignRows':
    case 'gdAreas':
    case 'gdAuto':
      return !!gridClasses(name, value);
  }
}
