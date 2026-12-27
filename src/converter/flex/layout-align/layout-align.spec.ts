import { expectDivClasses } from '../../../util/test-util';

describe('fxLayoutAlign defaults', () => {
  it.each(['fxLayoutAlign', 'fxLayoutAlign=""'])('aligns %s at the start', attribute => {
    expectDivClasses(attribute, 'flex justify-start content-stretch items-stretch');
  });

  it('applies the breakpoint to every alignment class', () => {
    expectDivClasses('fxLayoutAlign.xs', 'xs:flex xs:justify-start xs:content-stretch xs:items-stretch');
  });
});

describe.each([
  ['start', 'justify-start'],
  ['flex-start', 'justify-start'],
  ['center', 'justify-center'],
  ['end', 'justify-end'],
  ['flex-end', 'justify-end'],
  ['space-around', 'justify-around'],
  ['space-between', 'justify-between'],
  ['space-evenly', 'justify-evenly'],
])('fxLayoutAlign main axis %s', (main, justify) => {
  it('stretches items when the cross axis is omitted', () => {
    expectDivClasses(`fxLayoutAlign="${main}"`, `flex ${justify} content-stretch items-stretch`);
  });

  it.each([
    ['stretch', 'content-stretch items-stretch'],
    ['start', 'content-start items-start'],
    ['flex-start', 'content-start items-start'],
    ['center', 'content-center items-center'],
    ['end', 'content-end items-end'],
    ['flex-end', 'content-end items-end'],
    ['space-around', 'content-around items-stretch'],
    ['space-between', 'content-between items-stretch'],
    ['baseline', 'content-baseline items-baseline'],
  ])('aligns the cross axis with %s', (cross, align) => {
    expectDivClasses(`fxLayoutAlign="${main} ${cross}"`, `flex ${justify} ${align}`);
  });
});
