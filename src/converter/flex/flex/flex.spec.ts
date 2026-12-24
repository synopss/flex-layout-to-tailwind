import { expectValidConversion } from '../../../util/test-util';

describe('fxFlex directive migration', () => {
  it('should convert fxFlex with no value', () => {
    expectValidConversion(`<div fxFlex></div>`, 'flex-1');
  });

  it('should convert fxFlex with empty value', () => {
    expectValidConversion(`<div fxFlex=""></div>`, 'flex-1');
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
    expectValidConversion(`<div fxFlex="${value}"></div>`, classes);
  });

  it('should convert fxFlex="1 1 0%"', () => {
    expectValidConversion(`<div fxFlex="1 1 0%"></div>`, 'flex-1');
  });

  it('should convert fxFlex="1 1 auto"', () => {
    expectValidConversion(`<div fxFlex="1 1 auto"></div>`, 'flex-auto');
  });

  it('should convert fxFlex="0 1 auto"', () => {
    expectValidConversion(`<div fxFlex="0 1 auto"></div>`, 'flex-initial');
  });

  it('should convert fxFlex="0 0 auto"', () => {
    expectValidConversion(`<div fxFlex="0 0 auto"></div>`, 'flex-none');
  });

  it('should convert fxFlex="grow"', () => {
    expectValidConversion(`<div fxFlex="grow"></div>`, 'grow shrink basis-full max-w-[100%] box-border');
  });

  it('should convert fxFlex="initial"', () => {
    expectValidConversion(`<div fxFlex="initial"></div>`, 'flex-initial');
  });

  it('should convert fxFlex="auto"', () => {
    expectValidConversion(`<div fxFlex="auto"></div>`, 'flex-auto');
  });

  it('should convert fxFlex="none"', () => {
    expectValidConversion(`<div fxFlex="none"></div>`, 'flex-none');
  });

  it('should convert fxFlex="nogrow"', () => {
    expectValidConversion(`<div fxFlex="nogrow"></div>`, 'flex-initial');
  });

  it('should convert fxFlex="noshrink"', () => {
    expectValidConversion(`<div fxFlex="noshrink"></div>`, 'grow shrink-0 basis-auto');
  });

  it('should convert fxFlex, fxShrink and fxGrow with valid tailwind values', () => {
    expectValidConversion(`<div fxFlex fxShrink="1" fxGrow="1"></div>`, 'grow shrink basis-0');
  });

  it('should convert fxFlex, fxShrink and fxGrow with non-valid tailwind values', () => {
    expectValidConversion(`<div fxFlex fxShrink="2" fxGrow="2"></div>`, 'grow-[2] shrink-[2] basis-0');
  });

  it('should convert fxFlex with a value while overriding fxGrow and fxShrink', () => {
    expectValidConversion(`<div fxFlex="1 1 0%" fxShrink="2" fxGrow="1"></div>`, 'flex-1');
  });

  it('should convert fxFlex with breakpoint', () => {
    expectValidConversion(`<div fxFlex.xs></div>`, 'xs:flex-1');
  });

  it('should convert fxFlex, fxShrink and fxGrow with breakpoint', () => {
    expectValidConversion(`<div fxFlex.xs fxShrink="1" fxGrow="1"></div>`, 'xs:grow xs:shrink xs:basis-0');
  });
});
