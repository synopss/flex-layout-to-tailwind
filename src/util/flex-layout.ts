import { Breakpoint, FLEX_LAYOUT_BREAKPOINTS, flexLayoutAttribute } from './breakpoint';

export const gridContainers = [
  'gdColumns',
  'gdRows',
  'gdGap',
  'gdAlignColumns',
  'gdAlignRows',
  'gdAreas',
  'gdAuto',
] as const;

export const gridItems = ['gdArea', 'gdColumn', 'gdRow', 'gdGridAlign'] as const;

export const FLEX_LAYOUT_ATTRIBUTES = [
  'fxLayout',
  'fxLayoutAlign',
  'fxLayoutGap',
  'fxFlex',
  'fxGrow',
  'fxShrink',
  'fxFlexOrder',
  'fxFlexOffset',
  'fxFlexAlign',
  'fxFlexFill',
  'fxFill',
  'fxShow',
  'fxHide',
  ...gridContainers,
  ...gridItems,
] as const;

export type FlexLayoutAttribute = (typeof FLEX_LAYOUT_ATTRIBUTES)[number];

// Match complete names so bindings and unsupported suffixes stay untouched.
const directives = new Map<string, { name: FlexLayoutAttribute; breakpoint?: Breakpoint }>();
for (const name of FLEX_LAYOUT_ATTRIBUTES) {
  directives.set(name, { name });
  if (name === 'fxFlexFill' || name === 'fxFill') continue;

  for (const breakpoint of FLEX_LAYOUT_BREAKPOINTS) {
    if (breakpoint === 'print' && name !== 'fxShow' && name !== 'fxHide') continue;
    directives.set(flexLayoutAttribute(name, breakpoint), { name, breakpoint });
  }
}

export type DirectiveGroup = Partial<Record<FlexLayoutAttribute, string>>;
export type DirectiveGroups = Map<Breakpoint | undefined, DirectiveGroup>;

export function groupDirectives(attributes: Record<string, string>) {
  const groups: DirectiveGroups = new Map();
  for (const [attribute, value] of Object.entries(attributes)) {
    const directive = directives.get(attribute);
    if (!directive) continue;

    const { name, breakpoint } = directive;
    const group = groups.get(breakpoint) ?? {};
    // Angular compares visibility with the exact string 'false' and splits
    // alignment and flow fields on single spaces. Keep those values intact.
    group[name] = /^(?:fxShow|fxHide|gdAlignColumns|gdAlignRows|gdGridAlign|gdAuto)$/.test(name)
      ? value
      : value.trim().replace(/\s+/g, ' ');
    groups.set(breakpoint, group);
  }
  return groups;
}

// Angular strips data- for property bindings and interpolated inputs.
// A plain static data-* attribute still belongs to the HTML element.
export function angularInput(name: string, value: string): string {
  // Interpolation also creates property bindings, e.g. class.hidden="{{hide}}".
  if (/^(?:className$|(?:class|style|attr)\.)/.test(name) && value.includes('{{')) return `[${name}]`;
  if (!/^data-/i.test(name)) return name;
  const input = name.slice(5);
  if (input.startsWith('[') || input.startsWith('bind-')) return input;
  return value.includes('{{') ? `[${input}]` : name;
}

// Compare [name], bind-name and bare names after normalizing data-* inputs.
export function unboundName(input: string): string {
  return input.replace(/^(?:\[|bind-)|\]$/g, '');
}

export function isGridContainer(input: string) {
  const name = input.split('.', 1)[0];
  return gridContainers.some(owner => name === owner);
}

// Item placement affects how a grid child sits in its parent. It does
// not control the child's display or its own children's flex direction.
export function isGridItem(input: string) {
  const name = unboundName(input).split('.', 1)[0];
  return gridItems.some(item => name === item);
}
