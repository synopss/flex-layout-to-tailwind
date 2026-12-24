import { expect, test } from 'vitest';
import { prefixUtility } from './prefix';

test.for([
  ['flex', 'tw-flex'],
  ['xs:flex-col', 'xs:tw-flex-col'],
  ['gt-sm:hover:!-mt-2', 'gt-sm:hover:!-tw-mt-2'],
  ['[&>*:not(:last-child)]:mr-[10%]', '[&>*:not(:last-child)]:tw-mr-[10%]'],
  ['md:bg-[url(https://example.test/a)]', 'md:tw-bg-[url(https://example.test/a)]'],
  ['sm:[display:revert]', 'sm:[display:revert]'],
])('uses the Tailwind version to position a prefix in %s', ([token, expected]) => {
  expect(prefixUtility(token)).toBe(token);
  expect(prefixUtility(token, { major: 3, prefix: 'tw-' })).toBe(expected);
  expect(prefixUtility(token, { major: 4, prefix: 'tw' })).toBe(`tw:${token}`);
});
