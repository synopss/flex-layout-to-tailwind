import type { Element } from 'domhandler';
import { type Breakpoint, classesWithBreakpoint, flexLayoutAttribute } from '../util/breakpoint';
import type { DirectiveGroup } from '../util/flex-layout';
import { addClasses } from '../util/html';
import { isArbitraryValue, toTailwindValue } from '../util/tailwind';

type GridDirective = 'gdColumns' | 'gdRows' | 'gdGap';

function trackList(value: string): string | undefined {
  // Support explicit tracks and one level of repeat/minmax. Don't interpolate
  // arbitrary CSS or template expressions into a Tailwind class.
  const length = /^(?:0|auto|min-content|max-content|\d+(?:\.\d+)?(?:fr|px|em|rem|%|vw|vh))$/;
  const track = (token: string) => {
    const bounds = /^minmax\(([^,()]+),([^,()]+)\)$/.exec(token);
    return bounds ? length.test(bounds[1]) && length.test(bounds[2]) : length.test(token);
  };
  const tracks = value.replace(/ *, */g, ',').split(' ');
  for (const token of tracks) {
    const repeat = /^repeat\((?:[1-9]\d*|auto-fill|auto-fit),(.+)\)$/.exec(token);
    if (!track(repeat?.[1] ?? token)) return;
  }
  return tracks.join('_');
}

function gapClasses(value: string): string | undefined {
  const values = value.split(' ');
  if (values.length > 2 || values.some(v => v !== '0' && !isArbitraryValue(v))) return;
  const [row, column] = values.map(v => toTailwindValue(v));
  return column ? `gap-y-${row} gap-x-${column}` : `gap-${row}`;
}

export function gridClasses(name: GridDirective, value: string) {
  if (name === 'gdGap') return gapClasses(value);

  const tracks = trackList(value);
  if (tracks) return `grid-${name === 'gdColumns' ? 'cols' : 'rows'}-[${tracks}]`;
}

export function convertGrid(element: Element, group: DirectiveGroup, breakpoint?: Breakpoint) {
  for (const name of ['gdColumns', 'gdRows', 'gdGap'] as const) {
    const value = group[name];
    if (value === undefined) continue;

    const classes = gridClasses(name, value);
    if (!classes) continue;
    addClasses(element, classesWithBreakpoint(classes, breakpoint));
    delete element.attribs[flexLayoutAttribute(name, breakpoint)];
  }
}
