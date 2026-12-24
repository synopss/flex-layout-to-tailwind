import { convertFile } from '../converter/converter';
import { loadHtml, templateElements } from './html';

function convertedDivClasses(html: string, childOnly: boolean) {
  const elements = templateElements(loadHtml(html));
  convertFile(elements);
  return elements
    .filter(element =>
      childOnly ? element.parent && 'name' in element.parent && element.parent.name === 'div' : element.name === 'div',
    )
    .map(element => element.attribs.class);
}

export function expectValidConversion(html: string, expectedClasses: string): void {
  expect(convertedDivClasses(html, false)).toContain(expectedClasses);
}

export function expectValidChildConversion(html: string, expectedClasses: string): void {
  expect(convertedDivClasses(html, true)).toContain(expectedClasses);
}
