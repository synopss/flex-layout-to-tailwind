import { type Element } from 'domhandler';
import { addClasses } from '../../../util/html';

export function convertFxFlexFillToTailwind(element: Element): void {
  addClasses(element, 'h-full w-full min-h-full min-w-full');
  delete element.attribs['fxFlexFill'];
  delete element.attribs['fxFill'];
}
