import { gridItemClasses } from './grid-items';
import { gridClasses } from './grid';
import { FlexLayoutAttribute } from '../util/flex-layout';
import { isArbitraryValue } from '../util/tailwind';

const nonNegativeNumber = /^\d+(?:\.\d+)?$/;
const alignment = /^(?:(?:flex-)?(?:start|end)|center|space-around|space-between)$/;

function isBasis(value: string) {
  return value === 'auto' || nonNegativeNumber.test(value) || isArbitraryValue(value);
}

function isLayoutAlignment(value: string) {
  const [main, cross, extra] = value.split(' ');
  if (extra !== undefined) return false;
  if (!alignment.test(main) && main !== 'space-evenly') return false;
  return !cross || alignment.test(cross) || cross === 'stretch' || cross === 'baseline';
}

function isLayoutGap(value: string) {
  const [size, mode, extra] = value.split(' ');
  if (extra !== undefined || (mode && mode !== 'grid')) return false;
  return size === '0' || isArbitraryValue(size);
}

function isFlexSize(value: string) {
  if (/^(?:grow|nogrow|noshrink|initial|none)$/.test(value) || isBasis(value)) return true;
  const [grow, shrink, basis, extra] = value.split(' ');
  if (extra !== undefined || basis === undefined) return false;
  return nonNegativeNumber.test(grow) && nonNegativeNumber.test(shrink) && isBasis(basis);
}

// Validate before conversion so an unknown value cannot silently fall back
// to the default utility. Bare directives have their own defaults.
export function isLiteral(name: FlexLayoutAttribute, value: string): boolean {
  switch (name) {
    case 'fxLayout':
      return !value || /^(?:row|column)(?:-reverse)?(?: (?:wrap|wrap-reverse|nowrap))?(?: inline)?$/i.test(value);
    case 'fxLayoutAlign':
      return !value || isLayoutAlignment(value);
    case 'fxLayoutGap':
      return !value || isLayoutGap(value);
    case 'fxFlex':
      return !value || isFlexSize(value);
    case 'fxGrow':
    case 'fxShrink':
      return nonNegativeNumber.test(value);
    case 'fxFlexOffset':
      return !value || nonNegativeNumber.test(value) || isArbitraryValue(value);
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
