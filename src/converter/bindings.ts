import { Element } from 'domhandler';
import { angularInput, isGridContainer } from '../util/flex-layout';
import {
  addBinding,
  addClasses,
  decodedValue,
  conflictUtility,
  layoutUtility,
  normalizedStyle,
  utility,
} from '../util/html';
import { hasLayoutConflict } from './extended/show-hide';
import { isLiteral } from './literals';
import { utilityName } from '../util/tailwind';

type Attributes = Record<string, string>;
type Project = (attrs: Attributes) => string[] | undefined;
type Choice = { name: string; condition: string; yes: string; no: string };
type Input = { key: string; name: string; value: string; bound: boolean; interpolated: boolean };

// Keep binding text out of utility names. Only repeat simple property reads
// when zero factors change Flex-Layout's min/max constraints.
const property = /^[a-zA-Z_$][\w$]*(?:\??\.[a-zA-Z_$][\w$]*)*$/;
function inputs(attrs: Attributes): Input[] {
  return Object.entries(attrs).map(([key, raw]) => {
    const input = angularInput(key, raw);
    const binding = /^(?:\[(.+)\]|bind-(.+))$/.exec(input);
    const interpolation = /^\s*\{\{\s*([^{}]+?)\s*\}\}\s*$/.exec(raw);
    return {
      key,
      name: binding?.[1] ?? binding?.[2] ?? input,
      value: (interpolation?.[1] ?? raw).trim(),
      bound: !!binding || !!interpolation,
      interpolated: !!interpolation,
    };
  });
}

// A whole-class binding can replace generated utilities or introduce
// conflicting sizing classes, even when the new classes are all static.
function bindsClasses({ name, value, bound }: Input) {
  return (
    /^ngClass(?:\.|$)/.test(name) ||
    (['class', 'attr.class', 'className'].includes(name) && (bound || value.includes('{{')))
  );
}

// Render all complete alternatives through the literal converter first. If any
// input would remain, abandon the entire family before touching the real tag.
function applyAlternatives(
  element: Element,
  family: Input[],
  attrs: Attributes,
  choices: Choice[],
  bindings: Attributes,
  project: Project,
) {
  // Each bit selects one branch of a conditional input. Use the same bit
  // order below to rebuild the Angular expression from the resulting classes.
  const cases: string[][] = [];
  for (let index = 0; index < 2 ** choices.length; index++) {
    const values = { ...attrs };
    choices.forEach(({ name, yes, no }, bit) => {
      values[name] = index & (1 << bit) ? yes : no;
    });
    const tokens = project(values);
    if (!tokens) return;
    cases.push(tokens);
  }

  const common = cases[0].filter(token => cases.every(tokens => tokens.includes(token)));
  const alternatives = cases.map(tokens =>
    tokens
      .filter(token => !common.includes(token))
      .map(token => utility(element, token))
      .join(' '),
  );

  function expression(bit: number, index: number): string {
    if (bit === choices.length) return `'${alternatives[index]}'`;
    const yes = expression(bit + 1, index | (1 << bit));
    const no = expression(bit + 1, index);
    if (yes === no) return yes;
    const branch = `${choices[bit].condition} ? ${yes} : ${no}`;
    return bit ? `(${branch})` : branch;
  }

  if (alternatives.some(Boolean)) {
    if (inputs(element.attribs).some(bindsClasses)) return;
    bindings['[class]'] = expression(0, 0);
  }

  for (const { key } of family) delete element.attribs[key];
  if (common.length) addClasses(element, common.join(' '));
  for (const [name, value] of Object.entries(bindings)) addBinding(element, name, value);
}

const boundLiteral = /^(?:'([^']*)'|"([^"]*)"|(\d+(?:\.\d+)?))$/;

function basisLiteral(expression: string) {
  const match = boundLiteral.exec(expression);
  if (!match) return;
  const basis = match[1] ?? match[2] ?? match[3];
  return isLiteral('fxFlex', basis) ? basis : undefined;
}

// Logical dimensions can resolve to either physical axis depending on writing-mode.
const sizingProperty =
  /^(?:box-?sizing|flex(?:-?grow|-?shrink|-?basis)?|(?:min|max)-?(?:width|height|(?:inline|block)-?size)|--fltt-(?:grow|shrink))$/i;

function hasSizingStyle({ name, value, bound }: Input) {
  if (name === 'style') {
    const declarations = normalizedStyle(value);
    return bound || declarations.split(';').some(part => sizingProperty.test(part.split(':', 1)[0].trim()));
  }
  if (/^(?:ngStyle|attr\.style)(?:\.|$)/i.test(name)) return true;
  return name.startsWith('style.') && sizingProperty.test(name.split('.')[1]);
}

// Check the utility after stripping the configured prefix. Keep variants on
// the token itself so that a responsive class can't match a base projection.
function sizingUtility(element: Element, token: string) {
  // Tailwind 3 emits arbitrary properties without the configured prefix.
  for (const [, name] of token.matchAll(/(?:^|:)!?\[([\w-]+):/g)) {
    if (sizingProperty.test(name)) {
      return conflictUtility(element, token);
    }
  }
  const normalized = layoutUtility(element, token);
  const name = utilityName(normalized);
  if (/^(?:grow|shrink|flex-grow|flex-shrink)(?:-|$)/.test(name)) return normalized;
  if (/^(?:basis-|(?:min|max)-(?:[wh]|inline|block)-|box-content$|flex-(?:auto$|none$|initial$|[0-9[(]))/.test(name)) {
    return normalized;
  }
  return '';
}

function sizingClasses(element: Element) {
  return decodedValue(element.attribs.class ?? '')
    .split(/\s+/)
    .map(token => sizingUtility(element, token))
    .filter(Boolean);
}

function blockedSizing(element: Element, all: Input[]) {
  // Flex-Layout exposes only the unsuffixed fxGrow and fxShrink inputs.
  return all.some(
    input =>
      /^(?:fxGrow|fxShrink)\./.test(input.name) ||
      /^(?:fxFill|fxFlexFill)$/.test(input.name) ||
      bindsClasses(input) ||
      hasSizingStyle(input) ||
      (input.name.startsWith('class.') && sizingUtility(element, input.name.slice(6))),
  );
}

// If grouped conversion declined a conflict, the literal pass must not
// migrate just the owner or expand away any of its responsive aliases.
export function preserveSizing(element: Element) {
  return blockedSizing(element, inputs(element.attribs)) || sizingClasses(element).length > 0;
}

function planFlexBindings(family: Input[]) {
  const attrs: Attributes = {};
  const bindings: Attributes = {};
  const choices: Choice[] = [];
  const factors: string[] = [];

  for (const { name, value, bound, interpolated } of family) {
    if (!bound) {
      attrs[name] = value;
      continue;
    }

    const literal = boundLiteral.exec(value);
    if (literal) {
      const factor = name === 'fxGrow' || name === 'fxShrink';
      const text = literal[1] ?? literal[2] ?? literal[3];
      // The input setter defaults numeric zero and the empty string to one.
      // String '0' (including an interpolation result) is truthy and stays zero.
      attrs[name] = factor && (!text || (!interpolated && Number(literal[3]) === 0)) ? '1' : text;
      continue;
    }

    if (/^fxFlex(?:\.|$)/.test(name)) {
      // Only a finite choice of known bases can become statically discoverable utilities.
      const option = /^(!?[\w$.]+)\s*\?\s*(.+?)\s*:\s*(.+)$/.exec(value);
      if (!option || !property.test(option[1].replace(/^!/, ''))) return;
      const yes = basisLiteral(option[2]);
      const no = basisLiteral(option[3]);
      if (yes === undefined || no === undefined) return;
      choices.push({ name, condition: option[1], yes, no });
      continue;
    }

    if (!property.test(value) || (name !== 'fxGrow' && name !== 'fxShrink')) return;
    const factor = name === 'fxGrow' ? 'grow' : 'shrink';
    // The Angular setters use value || '1'. Interpolation first stringifies numbers.
    const normalized = interpolated ? `('' + (${value} ?? ''))` : value;
    bindings[`[style.--fltt-${factor}]`] = `${normalized} || '1'`;
    factors.push(factor);
    // Project with 2 for the nonzero case to avoid the flex-1 shorthand.
    // Replace both projected factors with the actual CSS variable below.
    choices.push({ name, condition: `('' + (${normalized} || '1')) === '0'`, yes: '0', no: '2' });
  }

  // At most one conditional basis and the two factors, independent of
  // breakpoint count. Explicit shorthands can override individual factors.
  const conditional = choices.filter(choice => choice.name.startsWith('fxFlex'));
  if (conditional.length > 1) return;
  if (factors.length) {
    const simple = (value: string) => !value || /^\d+(?:\.\d+)?(?:%|px|em|rem|vw|vh|vmin|vmax)?$/.test(value);
    if (conditional.some(({ yes, no }) => !simple(yes) || !simple(no))) return;
    if (
      Object.entries(attrs).some(([name, value]) => (name.startsWith('fxFlex') ? !simple(value) : name.includes('.')))
    ) {
      return;
    }
  }

  return { attrs, bindings, choices, factors };
}

function convertFlexBindings(element: Element, all: Input[], project: Project) {
  const family = all.filter(({ name }) => /^(?:fxFlex|fxGrow|fxShrink)(?:\.|$)/.test(name));
  if (!family.some(input => /^fxFlex(?:\.|$)/.test(input.name))) return;

  const existing = sizingClasses(element);
  if (!family.some(input => input.bound) && !existing.length) return;
  if (new Set(family.map(input => input.name)).size !== family.length) return;
  if (blockedSizing(element, all)) return;

  family.sort((a, b) => a.name.localeCompare(b.name));
  const plan = planFlexBindings(family);
  if (!plan) return;

  const { attrs, bindings, choices, factors } = plan;
  applyAlternatives(element, family, attrs, choices, bindings, values => {
    const tokens = project(values)?.map(token =>
      token.replace(/(^|:)(grow|shrink)(?:-0|-\[2\])$/, (original, prefix, factor) =>
        factors.includes(factor) ? `${prefix}${factor}-[var(--fltt-${factor})]` : original,
      ),
    );
    // A pre-existing utility is safe only when every outcome adds it anyway.
    if (existing.some(token => !tokens?.includes(token))) return;
    return tokens;
  });
}

function convertGridBindings(element: Element, all: Input[], project: Project) {
  // Grid item placement is independent of the container's display.
  const family = all.filter(({ name }) => /^gdInline(?:\.|$)/.test(name) || isGridContainer(name));
  const inline = family.find(input => input.name === 'gdInline');
  if (!inline || family.length < 2 || new Set(family.map(input => input.name)).size !== family.length) return;
  if (
    inline.value.includes('{{') ||
    all.some(({ name }) => /^fx(?:Hide|Show|Layout)/.test(name)) ||
    hasLayoutConflict(element, 'grid')
  ) {
    return;
  }
  const attrs: Attributes = {};
  for (const input of family) {
    if (input === inline) continue;
    if (input.bound || input.name.startsWith('gdInline.')) return;
    attrs[input.name] = element.attribs[input.key];
  }

  const choices: Choice[] = [];
  if (!inline.bound) {
    // CDK compares the decoded string to 'false' without trimming whitespace.
    const value = decodedValue(element.attribs[inline.key]);
    attrs.gdInline = value === 'false' ? 'false' : 'true';
  } else if (/^(true|false)$/.test(inline.value)) {
    attrs.gdInline = inline.value;
  } else {
    if (!property.test(inline.value) || inline.interpolated) return;
    const condition = `${inline.value} != null && '' + ${inline.value} !== 'false'`;
    choices.push({ name: 'gdInline', condition, yes: 'true', no: 'false' });
  }

  applyAlternatives(
    element,
    family,
    attrs,
    choices,
    {},
    ({ gdInline, ...tracks }) =>
      project(tracks)?.map(token => (gdInline === 'true' ? token.replace(/(^|:)grid$/, '$1inline-grid') : token)),
  );
}

export function convertDependencies(element: Element, convertLiterals: (item: Element) => void) {
  const all = inputs(element.attribs);
  const project: Project = attrs => {
    const item = new Element(element.name, attrs);
    item.parent = element.parent;
    convertLiterals(item);
    if (Object.keys(item.attribs).some(name => name !== 'class')) return;
    return item.attribs.class?.split(' ');
  };
  convertFlexBindings(element, all, project);
  convertGridBindings(element, all, project);
}
