const TAILWIND_DEFAULT_SPACING_VALUES = [
  0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5, 4, 5, 6, 7, 8, 9, 10, 11, 12, 14, 16, 20, 24, 28, 32, 36, 40, 44, 48, 52, 56, 60, 64,
  72, 80, 96,
];
export const TAILWIND_LAYOUT_VALUES = ['flex-row', 'flex-col', 'flex-row-reverse', 'flex-col-reverse'];
export const TAILWIND_COLUMN_VALUES = ['flex-col', 'flex-col-reverse'];

export function isArbitraryValue(value: string): boolean {
  return /^\d+(\.\d+)?(px|em|rem|%|vw|vh|vmin|vmax)$/.test(value);
}

export function toTailwindValue(value: string): string {
  if (value === '0') return '0';
  if (!isArbitraryValue(value)) return '';

  if (value.endsWith('px')) {
    const pixels = parseFloat(value);
    if (pixels === 1) return 'px';

    const spacing = pixels / 4;
    if (TAILWIND_DEFAULT_SPACING_VALUES.includes(spacing)) return String(spacing);
  }

  return `[${value}]`;
}

// For simple layout tokens, compare the utility without its breakpoint
// or either Tailwind version's important modifier.
export function utilityName(token: string): string {
  return token.slice(token.lastIndexOf(':') + 1).replace(/^!|!$/g, '');
}
