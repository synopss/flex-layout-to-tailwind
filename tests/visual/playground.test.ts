import { join } from 'node:path';
import type { Browser, Page } from 'playwright-core';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { launchBrowser } from './browser';

const dist = join(import.meta.dirname, '../../playground/dist');
let browser: Browser;

beforeAll(async () => {
  browser = await launchBrowser();
}, 60_000);

afterAll(async () => {
  await browser?.close();
});

// Serve the production bundle from disk on an intercepted, secure test origin.
// No live server, external requests or network permissions are needed.
async function openPlayground(page: Page) {
  const unexpected: string[] = [];
  page.on('pageerror', error => unexpected.push(error.message));
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin === 'https://fltt.test' && /^\/(?:assets\/[\w-]+\.(?:css|js))?$/.test(url.pathname)) {
      return route.fulfill({ path: join(dist, url.pathname === '/' ? 'index.html' : url.pathname) });
    }
    unexpected.push(url.href);
    return route.abort();
  });
  await page.goto('https://fltt.test/');
  return unexpected;
}

test('playground copies migrated HTML and compares responsive layouts', { timeout: 60_000 }, async () => {
  const page = await browser.newPage({ permissions: ['clipboard-read', 'clipboard-write'] });
  const unexpected = await openPlayground(page);
  const html = await page.locator('#output').textContent();
  expect(html).toContain('xs:flex-col');
  await page.click('#copy');
  await page.getByText('Copied!').waitFor();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(html);

  const directions = () =>
    page.locator('.layout').evaluateAll(rows => rows.map(row => getComputedStyle(row).flexDirection));
  expect(await directions()).toEqual(['row', 'row']);
  await page.getByRole('button', { name: 'Phone' }).click();
  expect(await directions()).toEqual(['column', 'column']);
  await page.fill('#input', '<div fxLayout.gt-xs="column" fxLayout.md="row"><i>A</i><i>B</i></div>');
  await page.fill('#width', '1024');
  expect(await directions()).toEqual(['row', 'row']);
  await page.fill('#width', '1280');
  expect(await directions()).toEqual(['column', 'column']);
  await page.getByRole('button', { name: 'Phone' }).click();
  await page.selectOption('#example', 'visibility');
  expect(await page.locator('#after').innerText()).not.toContain('Projects');
  await page.getByRole('button', { name: 'Tablet' }).click();
  expect(await page.locator('#after').innerText()).toContain('Projects');
  await page.selectOption('#example', 'bindings');
  expect(await page.locator('#output').textContent()).toContain('[style.--fltt-grow]');
  expect(await page.locator('#output').textContent()).toContain('gap-x-[10%]');
  const gaps = await page.locator('.layout').evaluateAll(rows => rows.map(row => getComputedStyle(row).columnGap));
  expect(gaps[0]).toContain('10%');
  expect(gaps[1]).toBe(gaps[0]);
  await page.setViewportSize({ width: 375, height: 740 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.click('#guide');
  expect(await page.getByRole('dialog').isVisible()).toBe(true);
  expect(unexpected).toEqual([]);
  await page.close();
});

test('playground warns about bindings and keeps user markup inert', { timeout: 60_000 }, async () => {
  const page = await browser.newPage();
  const unexpected = await openPlayground(page);
  const group =
    '<div fxLayout="row"><img src="https://invalid.test/image" onerror="alert(1)"><script>alert(2)</script><a [fxFlex]="size">Link</a></div>';
  await page.fill('#input', group + '<section fxLayout="row"></section>');
  expect(await page.locator('#output').textContent()).toBe(group + '<section class="flex flex-row"></section>');
  const status = await page.locator('#status').textContent();
  expect(status).toContain('[fxFlex]');
  expect(status).toContain('fxLayout');
  expect(await page.locator('main img, main script, main a, main [onerror]').count()).toBe(0);
  expect(unexpected).toEqual([]);
  await page.close();
});
