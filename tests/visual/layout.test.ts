import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Browser, Page } from 'playwright-core';
import postcss from 'postcss';
import tailwindcss from 'tailwindcss';
import { build } from 'vite';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { launchBrowser } from './browser';

declare const fixture: typeof import('./render');
const original = ['cards.html', 'responsive.html']
  .map(name => readFileSync(join(import.meta.dirname, name), 'utf8'))
  .join('\n');
const project = mkdtempSync(join(tmpdir(), 'fltt-visual-'));
const bundle = join(project, 'render.js');
let browser: Browser;
let before: Page;
let after: Page;
let migrated: string;
let utilities: string;

beforeAll(async () => {
  const template = join(project, 'cards.html');
  writeFileSync(template, original);
  const cli = join(import.meta.dirname, '../../dist/main.js');
  execFileSync(process.execPath, [cli, '--templates-only', '--input', project], { cwd: project, timeout: 30000 });
  migrated = readFileSync(template, 'utf8');
  expect(migrated).not.toMatch(/\b(?:fx(?:Layout|Flex|Hide|Show|Grow|Shrink)|gd(?:Inline|Columns))/);

  const config = createRequire(import.meta.url)('../../stubs/config.js');
  const plugin = tailwindcss({ ...config, content: [{ raw: migrated, extension: 'html' }] });
  utilities = (await postcss([plugin]).process('@tailwind utilities;', { from: undefined })).css;
  await build({
    configFile: false,
    logLevel: 'error',
    build: {
      outDir: project,
      emptyOutDir: false,
      lib: {
        entry: join(import.meta.dirname, 'render.ts'),
        name: 'fixture',
        formats: ['iife'],
        fileName: () => 'render.js',
      },
    },
  });
  browser = await launchBrowser();
  [before, after] = await Promise.all([render(true), render(false)]);
}, 90_000);

afterAll(async () => {
  rmSync(project, { recursive: true, force: true });
  await browser?.close();
});

async function render(legacy: boolean) {
  const page = await browser.newPage({ viewport: { width: 375, height: 160 } });
  await page.setContent('<!doctype html><app-root></app-root>');
  await page.addStyleTag({
    content: `
      body { margin: 0; font: 16px/40px sans-serif; }
      section > div { background: gold; width: 110px; height: 40px; }
      section > div + div { background: skyblue; }
      /* Keep the original cards screenshot isolated. The fixed width makes 10% spacing measurable on both axes. */
      #responsive { width: 320px; margin-top: 160px; }
      #wrapping { width: 160px; }
      #wrapping > i { width: 110px; height: 40px; }
      ${legacy ? '' : utilities}
    `,
  });
  await page.addScriptTag({ path: bundle });
  const data = { html: legacy ? original : migrated, legacy };
  await page.evaluate(({ html, legacy }) => fixture.render(html, legacy), data);
  return page;
}

function measure(page: Page) {
  return page.locator('section > div').evaluateAll(cards =>
    cards.map(card => {
      const { x, y, width, height } = card.getBoundingClientRect();
      return { x, y, width, height, text: card.textContent, title: card.getAttribute('title') };
    }),
  );
}

function measureResponsive(page: Page) {
  return page.evaluate(() => {
    const style = (id: string) => getComputedStyle(document.getElementById(id)!);
    const shown = style('shown-layout');
    const overlap = style('overlap');
    const nested = style('nested');
    const offset = style('offset');
    const gap = style('gap');
    const children = (id: string) =>
      Array.from(document.getElementById(id)!.children, child => child.getBoundingClientRect());
    const [first, second] = children('gap');
    const [start, offsetChild] = children('gap-offset');
    const [right, left] = children('gap-reverse');
    const [a, b] = children('hidden-gap');
    const [last, firstInOrder] = children('ordered-gap');
    const [leftCard, rightCard] = children('conditional-gap');
    const [firstLine, secondLine] = children('wrapped-gap');
    const column = gap.flexDirection === 'column';
    return {
      hiddenDisplay: style('hidden-layout').display,
      shownDisplay: shown.display,
      shownDirection: shown.display === 'none' ? null : shown.flexDirection,
      overlap: { display: overlap.display, direction: overlap.flexDirection },
      nested: { display: nested.display, direction: nested.flexDirection, justify: nested.justifyContent },
      offset: { top: offset.marginTop, left: offset.marginLeft },
      hiddenGap: b.left - a.right,
      orderedGap: last.left - firstInOrder.right,
      inlineStyle: style('inline-style').display,
      inlineRestore: style('inline-restore').display,
      falseText: style('false-text').display,
      emptyText: style('empty-text').display,
      boundHide: style('bound-hide').display,
      boundGrid: style('bound-grid').display,
      implicitWidths: children('implicit-row').map(rect => rect.width),
      conditionalDisplay: style('conditional').display,
      conditionalGap: rightCard.left - leftCard.right,
      wrappedGap: secondLine.top - firstLine.top,
      gridPadding: Array.from(document.querySelectorAll('#grid-gap > i'), item => {
        const { paddingRight, paddingBottom } = getComputedStyle(item);
        return [paddingRight, paddingBottom];
      }),
      gridDisplays: [style('space-grid').display, style('entity-grid').display],
      item: [style('bound-item').flexGrow, style('bound-item').flexShrink, style('bound-item').maxWidth],
      length: [style('bound-length').minWidth, style('bound-length').maxWidth],
      gapWithOffset: offsetChild.left - start.right,
      reversedGap: right.left - left.right,
      wrapping: { wrap: style('wrapping').flexWrap, height: style('wrapping').height },
      inlineDisplay: style('shown-inline').display,
      columnSizes: children('column-sizes').map(rect => rect.height),
      fixedSizes: children('fixed-sizes').map(rect => rect.width),
      responsiveSizes: children('responsive-sizes').map(rect => rect.width),
      gap: {
        direction: gap.flexDirection,
        x: second.left - (column ? first.left : first.right),
        y: second.top - (column ? first.bottom : first.top),
      },
    };
  });
}

test.for([375, 599, 600, 768, 959, 960, 1024, 1279, 1280, 1440])(
  'matches Angular Flex-Layout at %ipx',
  { timeout: 30000 },
  async (width, t) => {
    t.onTestFailed(async () => {
      const dir = join(import.meta.dirname, 'artifacts', String(width));
      mkdirSync(dir, { recursive: true });
      writeFileSync(join(dir, 'migrated.html'), migrated);
      await before.screenshot({ path: join(dir, 'original.png'), fullPage: true });
      await after.screenshot({ path: join(dir, 'migrated.png'), fullPage: true });
    });

    const viewport = { width, height: 160 };
    await Promise.all([before.setViewportSize(viewport), after.setViewportSize(viewport)]);

    // Let Angular process matchMedia updates. Also ensure the reference directives really ran.
    const column = width < 600 || (width >= 960 && width < 1280);
    const gap = width >= 600 && width < 960 ? 24 : 16;
    await expect
      .poll(() => measure(before), { timeout: 5000 })
      .toMatchObject([
        { x: 0, y: 0, text: 'First', title: 'First' },
        { x: column ? 0 : 110 + gap, y: column ? 40 + gap : 0 },
      ]);
    expect(await measure(after)).toEqual(await measure(before));
    const xs = width < 600;
    await expect
      .poll(() => measureResponsive(before), { timeout: 5000 })
      .toEqual({
        hiddenDisplay: 'none',
        shownDisplay: xs ? 'flex' : 'none',
        shownDirection: xs ? 'column' : null,
        overlap: { display: 'flex', direction: xs || (width >= 960 && width < 1280) ? 'row' : 'column' },
        nested: { display: 'flex', direction: 'row', justify: 'center' },
        offset: { top: xs ? '8px' : '0px', left: '0px' },
        hiddenGap: 32,
        orderedGap: 32,
        inlineStyle: xs ? 'none' : 'inline-block',
        inlineRestore: xs ? 'inline-block' : 'none',
        falseText: 'none',
        emptyText: 'none',
        boundHide: 'none',
        boundGrid: 'inline-grid',
        implicitWidths: [160, 160],
        conditionalDisplay: 'flex',
        conditionalGap: 32,
        wrappedGap: 160,
        gridPadding: Array(3).fill(['8px', '8px']),
        gridDisplays: ['inline-grid', 'grid'],
        item: ['2', '1', '50%'],
        length: ['100px', '100px'],
        gapWithOffset: 40,
        reversedGap: 32,
        wrapping: xs ? { wrap: 'nowrap', height: '40px' } : { wrap: 'wrap', height: '80px' },
        inlineDisplay: xs ? 'inline' : 'none',
        columnSizes: [100, 300],
        fixedSizes: [100, 300],
        responsiveSizes: xs ? [100, 220] : [0, 320],
        gap: { direction: xs ? 'column' : 'row', x: xs ? 0 : 32, y: xs ? 32 : 0 },
      });
    expect(await measureResponsive(after)).toEqual(await measureResponsive(before));
    const [expectedPixels, actualPixels] = await Promise.all([before.screenshot(), after.screenshot()]);
    expect(actualPixels.equals(expectedPixels), 'Screenshots differ. See artifacts/' + width).toBe(true);
  },
);

test('keeps main-axis bounds in sync as grow and shrink change at runtime', async () => {
  for (const [grow, shrink] of [
    ['0', '1'],
    ['0', '0'],
    ['2', '0'],
    ['2', '1'],
  ]) {
    const read = (page: Page) =>
      page.evaluate(
        ([grow, shrink]) => {
          fixture.changeFactors(grow, shrink);
          return ['bound-item', 'bound-length'].map(id => {
            const item = document.getElementById(id)!;
            const style = getComputedStyle(item);
            return {
              grow: style.flexGrow,
              shrink: style.flexShrink,
              basis: style.flexBasis,
              min: style.minWidth,
              max: style.maxWidth,
              width: item.getBoundingClientRect().width,
            };
          });
        },
        [grow, shrink],
      );
    const [reference, migrated] = await Promise.all([read(before), read(after)]);
    expect(reference[0]).toMatchObject({ grow, shrink });
    expect(migrated).toEqual(reference);
  }
});
