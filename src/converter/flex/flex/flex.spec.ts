import { expectDivClasses } from '../../../util/test-util';

it.each([
  ['fxFlex', 'flex-1'],
  ['fxFlex=""', 'flex-1'],
  ['fxFlex="1 1 0%"', 'flex-1'],
  ['fxFlex="1 1 auto"', 'flex-auto'],
  ['fxFlex="0 1 auto"', 'flex-initial'],
  ['fxFlex="0 0 auto"', 'flex-none'],
  ['fxFlex="grow"', 'grow shrink basis-full max-w-[100%] box-border'],
  ['fxFlex="initial"', 'flex-initial'],
  ['fxFlex="auto"', 'flex-auto'],
  ['fxFlex="none"', 'flex-none'],
  ['fxFlex="nogrow"', 'flex-initial'],
  ['fxFlex="noshrink"', 'grow shrink-0 basis-auto'],
  ['fxFlex fxShrink="1" fxGrow="1"', 'grow shrink basis-0'],
  ['fxFlex fxShrink="2" fxGrow="2"', 'grow-[2] shrink-[2] basis-0'],
  ['fxFlex="1 1 0%" fxShrink="2" fxGrow="1"', 'flex-1'],
  ['fxFlex.xs', 'xs:flex-1'],
  ['fxFlex.xs fxShrink="1" fxGrow="1"', 'xs:grow xs:shrink xs:basis-0'],
])('converts %s to %s', (attributes, classes) => {
  expectDivClasses(attributes, classes);
});

it.each([
  ['50', 'grow shrink basis-full max-w-[50%] box-border'],
  ['50%', 'grow shrink basis-full max-w-[50%] box-border'],
  ['52', 'grow shrink basis-full max-w-[52%] box-border'],
  ['33.3', 'grow shrink basis-full max-w-[33.3%] box-border'],
  ['66.6%', 'grow shrink basis-full max-w-[66.6%] box-border'],
  ['20px', 'grow shrink basis-[20px] min-w-[20px] max-w-[20px] box-border'],
  ['18px', 'grow shrink basis-[18px] min-w-[18px] max-w-[18px] box-border'],
  ['1 1 50%', 'grow shrink basis-full max-w-[50%] box-border'],
  ['2 2 50%', 'grow-[2] shrink-[2] basis-full max-w-[50%] box-border'],
  ['0 0 25%', 'grow-0 shrink-0 basis-full min-w-[25%] max-w-[25%] box-border'],
  ['1 0 25%', 'grow shrink-0 basis-[25%]'],
  ['0 1 10rem', 'grow-0 shrink basis-[10rem] max-w-[10rem] box-border'],
  ['1 0 10rem', 'grow shrink-0 basis-[10rem] min-w-[10rem] box-border'],
])('preserves the main-axis constraints of fxFlex="%s"', (value, classes) => {
  expectDivClasses(`fxFlex="${value}"`, classes);
});
