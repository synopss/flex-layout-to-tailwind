import { transformTemplate } from '../converter/transform';

export function expectDivClasses(attributes: string, classes: string) {
  const result = transformTemplate(`<div ${attributes}></div>`);
  expect(result).toEqual({ html: `<div class="${classes}"></div>`, warnings: [] });
  expect(transformTemplate(result.html)).toEqual(result);
}
