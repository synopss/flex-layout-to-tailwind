import { existsSync } from 'node:fs';
import { chromium } from 'playwright-core';

export function launchBrowser() {
  const executablePath =
    process.env.CHROMIUM_PATH || ['/usr/bin/google-chrome', '/usr/lib/chromium/chromium'].find(existsSync);
  return chromium.launch({ executablePath });
}
