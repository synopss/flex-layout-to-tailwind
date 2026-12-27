import type { Element } from 'domhandler';
import { type Breakpoint, classesWithBreakpoint, flexLayoutAttribute, SCREEN_ALIASES } from '../util/breakpoint';
import { type DirectiveGroup, type DirectiveGroups, gridContainers } from '../util/flex-layout';
import { addClasses } from '../util/html';
import { isArbitraryValue, toTailwindValue } from '../util/tailwind';

type GridDirective = (typeof gridContainers)[number];

// Each grid directive clears display when leaving its active range. This
// can undo another directive's grid display after a resize. Compare the
// actual screens, since different aliases may cover the same widths.
export function needsManualGridDisplay(groups: DirectiveGroups): boolean {
  if (groups.size < 2) return false;
  const values = [...groups.values()];
  const owners = gridContainers.filter(name => values.some(group => group[name] !== undefined));
  if (owners.length < 2) return false;
  // Only base inputs remain active in print, even if aliases span every screen.
  const base = groups.get(undefined);
  if (owners.some(name => base?.[name] !== undefined)) return owners.some(name => base?.[name] === undefined);
  return Object.values(SCREEN_ALIASES).some(aliases => {
    const active = owners.filter(name => aliases.some(alias => groups.get(alias)?.[name] !== undefined));
    return active.length > 0 && active.length < owners.length;
  });
}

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

function alignmentClasses(columns: boolean, value: string) {
  const [content, items = 'stretch', extra] = (value || 'start').split(' ');
  if (extra !== undefined || !/^(?:start|end|center|stretch|space-(?:around|between|evenly))$/.test(content)) return;
  if (!/^(?:start|end|center|stretch)$/.test(items)) return;
  // Tailwind uses flex-start/end for these utilities. Keep the exact grid
  // keywords, including when a breakpoint restores the default alignment.
  const contentProperty = columns ? 'align-content' : 'justify-content';
  const contentUtility = columns ? 'content' : 'justify';
  const itemsUtility = columns ? 'items' : 'justify-items';

  const main =
    content === 'start' || content === 'end'
      ? `[${contentProperty}:${content}]`
      : `${contentUtility}-${content.replace('space-', '')}`;
  const cross =
    columns && (items === 'start' || items === 'end') ? `[align-items:${items}]` : `${itemsUtility}-${items}`;
  return `${main} ${cross}`;
}

function hasRectangularAreas(rows: string[][]) {
  // Every occurrence of a name must fill a single rectangle. Check each
  // horizontal run against the preceding row without rescanning the matrix.
  const areas = new Map<string, { row: number; left: number; right: number }>();
  for (const [row, cells] of rows.entries()) {
    if (cells.length !== rows[0].length) return false;
    for (let left = 0; left < cells.length; left++) {
      const name = cells[left];
      if (/^\.+$/.test(name)) continue;
      if (!/^-?[a-zA-Z_][\w-]*$/.test(name)) return false;
      let right = left;
      while (cells[right + 1] === name) right++;
      const previous = areas.get(name);
      if (previous && (previous.row !== row - 1 || previous.left !== left || previous.right !== right)) return false;
      areas.set(name, { row, left, right });
      left = right;
    }
  }
  return true;
}

function areaClasses(value: string) {
  const rows = (value || 'none').split('|').map(row => row.trim().split(' '));
  if (!hasRectangularAreas(rows)) return;
  const template = rows.map(row => `'${row.map(cell => cell.replaceAll('_', '\\_')).join('_')}'`).join('_');
  return `[grid-template-areas:${template}]`;
}

export function gridClasses(name: GridDirective, value: string) {
  if (name === 'gdGap') return gapClasses(value);
  if (name === 'gdAlignColumns' || name === 'gdAlignRows') return alignmentClasses(name === 'gdAlignColumns', value);
  if (name === 'gdAreas') return areaClasses(value);
  if (name === 'gdAuto') {
    const flow = value || 'row';
    if (/^(?:(?:row|column)(?: dense)?|dense)$/.test(flow)) {
      return 'grid-flow-' + flow.replace('column', 'col').replace(' ', '-');
    }
    return;
  }

  const tracks = trackList(value);
  if (tracks) return `grid-${name === 'gdColumns' ? 'cols' : 'rows'}-[${tracks}]`;
}

export function convertGrid(element: Element, group: DirectiveGroup, breakpoint?: Breakpoint) {
  for (const name of gridContainers) {
    const value = group[name];
    if (value === undefined) continue;

    const classes = gridClasses(name, value);
    if (!classes) continue;
    addClasses(element, classesWithBreakpoint(classes, breakpoint));
    delete element.attribs[flexLayoutAttribute(name, breakpoint)];
  }
}
