import type { Element } from 'domhandler';
import { type Breakpoint, classesWithBreakpoint, flexLayoutAttribute } from '../util/breakpoint';
import { type DirectiveGroup, gridItems } from '../util/flex-layout';
import { addClasses } from '../util/html';

type GridItem = (typeof gridItems)[number];

function isLineName(token: string) {
  const reserved = /^(?:span|auto|default|inherit|initial|revert|revert-layer|unset)$/i;
  return /^-?[a-zA-Z_][\w-]*$/.test(token) && !reserved.test(token);
}

// A grid line can use a nonzero index, a name, or both. Spans use positive
// counts only. Avoid passing arbitrary expressions into a Tailwind utility.
function validLine(line: string) {
  if (line === 'auto') return true;
  let span = false;
  let index = 0;
  let named = false;
  for (const token of line.split(' ')) {
    if (token === 'span' && !span) {
      span = true;
    } else if (!index && /^-?[1-9]\d*$/.test(token)) {
      index = Number(token);
    } else if (!named && isLineName(token)) {
      named = true;
    } else {
      return false;
    }
  }
  return (named || index !== 0) && Number.isSafeInteger(index) && (!span || index >= 0);
}

function alignment(value: string) {
  const values = (value || 'stretch').split(' ');
  if (values.length > 2 || values.some(v => !/^(?:start|end|center|stretch)$/.test(v))) return;
  const [justify, align = 'stretch'] = values;
  // Tailwind can emit flex-start or flex-end. Preserve grid's exact keywords.
  const horizontal = justify === 'start' || justify === 'end' ? `[justify-self:${justify}]` : `justify-self-${justify}`;
  const vertical = align === 'start' || align === 'end' ? `[align-self:${align}]` : `self-${align}`;
  return `${horizontal} ${vertical}`;
}

export function gridItemClasses(name: GridItem, value: string) {
  if (name === 'gdGridAlign') return alignment(value);
  const lines = (value || 'auto').split(/ *\/ */);
  const maxLines = name === 'gdArea' ? 4 : 2;
  if (lines.length > maxLines || !lines.every(validLine)) return;
  const placement = lines.join('/').replaceAll('_', '\\_').replaceAll(' ', '_');
  if (name === 'gdArea') return `[grid-area:${placement}]`;
  const axis = name === 'gdColumn' ? 'col' : 'row';
  return placement === 'auto' ? `${axis}-auto` : `${axis}-[${placement}]`;
}

export function convertGridItems(element: Element, group: DirectiveGroup, breakpoint?: Breakpoint) {
  for (const name of gridItems) {
    if (group[name] === undefined) continue;
    const classes = gridItemClasses(name, group[name]);
    if (!classes) continue;
    addClasses(element, classesWithBreakpoint(classes, breakpoint));
    delete element.attribs[flexLayoutAttribute(name, breakpoint)];
  }
}
