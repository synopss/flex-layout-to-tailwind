import { convertFile } from '../converter/converter';
import { loadHtml, templateElements } from './html';

function convertedDivClasses(html: string) {
  const elements = templateElements(loadHtml(html));
  convertFile(elements);
  return elements.filter(element => element.name === 'div').map(element => element.attribs.class);
}

export function expectValidConversion(html: string, expectedClasses: string): void {
  expect(convertedDivClasses(html)).toContain(expectedClasses);
}
