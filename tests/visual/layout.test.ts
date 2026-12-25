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
import { measureCards, measureMixed, measureResponsive } from './measurements';

declare const fixture: typeof import('./render');
const original = ['cards.html', 'responsive.html']
  .map(name => readFileSync(join(import.meta.dirname, name), 'utf8'))
  .join('\n');
const retained = readFileSync(join(import.meta.dirname, 'retained.html'), 'utf8');
let partial: string;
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
  const mixed = join(project, 'retained.html');
  writeFileSync(mixed, retained);
  const cli = join(import.meta.dirname, '../../dist/main.js');
  execFileSync(process.execPath, [cli, '--templates-only', '--input', project], { cwd: project, timeout: 30000 });
  partial = readFileSync(mixed, 'utf8');
  expect(partial).toContain('id="independent" class="flex flex-col"');
  migrated = readFileSync(template, 'utf8');
  expect(migrated).not.toMatch(/\b(?:fx(?:Layout|Flex|Hide|Show|Grow|Shrink)|gd[A-Z])/);

  const config = createRequire(import.meta.url)('../../stubs/config.js');
  const plugin = tailwindcss({ ...config, content: [{ raw: migrated + '\n' + partial, extension: 'html' }] });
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

async function render(legacy: boolean, mixed?: string, width = 375) {
  const page = await browser.newPage({ viewport: { width, height: 160 } });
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
      ${legacy && !mixed ? '' : utilities}
    `,
  });
  await page.addScriptTag({ path: bundle });
  const data = { html: mixed ?? (legacy ? original : migrated), legacy };
  await page.evaluate(({ html, legacy }) => fixture.render(html, legacy), data);
  return page;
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
    const xs = width < 600;
    const column = xs || (width >= 960 && width < 1280);
    const gap = width >= 600 && width < 960 ? 24 : 16;
    await expect
      .poll(() => measureCards(before), { timeout: 5000 })
      .toMatchObject([
        { x: 0, y: 0, text: 'First', title: 'First' },
        { x: column ? 0 : 110 + gap, y: column ? 40 + gap : 0 },
      ]);
    expect(await measureCards(after)).toEqual(await measureCards(before));

    await expect
      .poll(() => measureResponsive(before), { timeout: 5000 })
      .toEqual({
        hiddenDisplay: 'none',
        shownDisplay: xs ? 'flex' : 'none',
        shownDirection: xs ? 'column' : null,
        overlap: { display: 'flex', direction: column ? 'row' : 'column' },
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

// Both sides of a partial migration use Flex-Layout and the same Tailwind CSS.
// Reusing the live pages tests Angular's updates after the initial render.
test.for([375, 1024])('preserves mixed layouts starting at %ipx', { timeout: 30000 }, async (initial, t) => {
  const pages = await Promise.all([render(true, retained, initial), render(true, partial, initial)]);
  t.onTestFinished(async () => {
    await Promise.all(pages.map(page => page.close()));
  });

  // Toggle without changing width first. A media update can otherwise
  // recalculate margins and hide a missing visibility notification.
  let activated = false;
  for (const [step, width] of [initial, initial, initial, initial === 375 ? 1024 : 375, initial].entries()) {
    const hidden = step % 2 === 0;
    activated ||= width === 375;
    await Promise.all(
      pages.map(async page => {
        await page.setViewportSize({ width, height: 720 });
        await page.evaluate(value => fixture.setHidden(value), hidden);
      }),
    );
    const expected = {
      hide: hidden ? '0px' : '8px',
      show: hidden ? '8px' : '0px',
      template: width === 375 ? 'column' : 'row',
      count: 2,
      implicit: activated ? 'flex' : 'block',
      containerDisplay: 'flex',
      spanDisplay: 'none',
      direction: 'row',
      lineOffset: 0,
      comment: 8,
      combined: 40,
      margin: 8,
      mixed: width === 375 ? 'column' : 'row',
      order: '3',
      afterText: 0,
      withinContents: 0,
      fillMargin: '0px',
      runtimeOrder: '2',
      implicitInline: 'flex',
      explicitInline: 'inline-flex',
      trailingSpace: 8,
      independent: 'column',
    };
    for (const page of pages) await expect.poll(() => measureMixed(page), { timeout: 5000 }).toEqual(expected);
  }
});

test('matches grid areas, flow, alignment and placement across a screen change', async () => {
  const measure = (page: Page) =>
    page.locator('#named-grid, #line-grid, #grid-flex, #grid-visibility').evaluateAll(grids =>
      grids.map(grid => {
        const style = getComputedStyle(grid);
        const parent = grid.getBoundingClientRect();
        return {
          display: style.display,
          areas: style.gridTemplateAreas,
          flow: style.gridAutoFlow,
          alignment: [style.alignContent, style.alignItems, style.justifyContent, style.justifyItems],
          items: Array.from(grid.children, item => {
            const css = getComputedStyle(item);
            const { x, y, width, height } = item.getBoundingClientRect();
            return [css.gridArea, css.justifySelf, css.alignSelf, x - parent.x, y - parent.y, width, height];
          }),
        };
      }),
    );
  for (const width of [599, 600, 375]) {
    const viewport = { width, height: 160 };
    await Promise.all([before.setViewportSize(viewport), after.setViewportSize(viewport)]);
    await expect.poll(async () => (await measure(before))[0].flow).toBe(width < 600 ? 'row' : 'column dense');
    expect(await measure(after)).toEqual(await measure(before));
  }
});

test('matches visibility when switching from screen to print', async () => {
  const viewport = { width: 375, height: 160 };
  await Promise.all([before.setViewportSize(viewport), after.setViewportSize(viewport)]);
  const display = (page: Page) =>
    page.evaluate(() => {
      const layout = document.getElementById('print-layout')!;
      return [
        ...Array.from(
          document.querySelectorAll('#screen-only, #print-only, #print-restore'),
          node => getComputedStyle(node).display,
        ),
        getComputedStyle(layout).flexDirection,
        getComputedStyle(layout.children[0]).display,
      ];
    });
  const screen = ['inline', 'none', 'none', 'column', 'none'];
  const print = ['none', 'inline', 'inline-block', 'row', 'block'];
  await expect.poll(() => display(before), { timeout: 5000 }).toEqual(screen);
  expect(await display(after)).toEqual(screen);

  // emulateMedia changes matchMedia but does not fire the browser's print
  // lifecycle events. Flex-Layout uses them to restore the active screen.
  const pages = [before, after];
  await Promise.all(pages.map(page => page.evaluate(() => window.dispatchEvent(new Event('beforeprint')))));
  await Promise.all(pages.map(page => page.emulateMedia({ media: 'print' })));
  await expect.poll(() => display(before), { timeout: 5000 }).toEqual(print);
  expect(await display(after)).toEqual(print);
  await Promise.all(pages.map(page => page.emulateMedia({ media: 'screen' })));
  await Promise.all(pages.map(page => page.evaluate(() => window.dispatchEvent(new Event('afterprint')))));
  await expect.poll(() => display(before), { timeout: 5000 }).toEqual(screen);
  expect(await display(after)).toEqual(screen);
});
