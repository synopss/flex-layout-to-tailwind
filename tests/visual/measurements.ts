import type { Page } from 'playwright-core';

export function measureCards(page: Page) {
  return page.locator('section > div').evaluateAll(cards =>
    cards.map(card => {
      const { x, y, width, height } = card.getBoundingClientRect();
      return { x, y, width, height, text: card.textContent, title: card.getAttribute('title') };
    }),
  );
}

export function measureResponsive(page: Page) {
  return page.evaluate(() => {
    const style = (id: string) => getComputedStyle(document.getElementById(id)!);
    const shown = style('shown-layout');
    const overlap = style('overlap');
    const nested = style('nested');
    const offset = style('offset');
    const gap = style('gap');
    const children = (id: string) =>
      Array.from(document.getElementById(id)!.children, child => child.getBoundingClientRect());
    const [first, second] = children('gap');
    const [start, offsetChild] = children('gap-offset');
    const [right, left] = children('gap-reverse');
    const [a, b] = children('hidden-gap');
    const [last, firstInOrder] = children('ordered-gap');
    const [leftCard, rightCard] = children('conditional-gap');
    const [firstLine, secondLine] = children('wrapped-gap');
    const column = gap.flexDirection === 'column';
    return {
      hiddenDisplay: style('hidden-layout').display,
      shownDisplay: shown.display,
      shownDirection: shown.display === 'none' ? null : shown.flexDirection,
      overlap: { display: overlap.display, direction: overlap.flexDirection },
      nested: { display: nested.display, direction: nested.flexDirection, justify: nested.justifyContent },
      offset: { top: offset.marginTop, left: offset.marginLeft },
      hiddenGap: b.left - a.right,
      orderedGap: last.left - firstInOrder.right,
      inlineStyle: style('inline-style').display,
      inlineRestore: style('inline-restore').display,
      falseText: style('false-text').display,
      emptyText: style('empty-text').display,
      boundHide: style('bound-hide').display,
      boundGrid: style('bound-grid').display,
      implicitWidths: children('implicit-row').map(rect => rect.width),
      conditionalDisplay: style('conditional').display,
      conditionalGap: rightCard.left - leftCard.right,
      wrappedGap: secondLine.top - firstLine.top,
      gridPadding: Array.from(document.querySelectorAll('#grid-gap > i'), item => {
        const { paddingRight, paddingBottom } = getComputedStyle(item);
        return [paddingRight, paddingBottom];
      }),
      gridDisplays: [style('space-grid').display, style('entity-grid').display],
      item: [style('bound-item').flexGrow, style('bound-item').flexShrink, style('bound-item').maxWidth],
      length: [style('bound-length').minWidth, style('bound-length').maxWidth],
      gapWithOffset: offsetChild.left - start.right,
      reversedGap: right.left - left.right,
      wrapping: { wrap: style('wrapping').flexWrap, height: style('wrapping').height },
      inlineDisplay: style('shown-inline').display,
      columnSizes: children('column-sizes').map(rect => rect.height),
      fixedSizes: children('fixed-sizes').map(rect => rect.width),
      responsiveSizes: children('responsive-sizes').map(rect => rect.width),
      gap: {
        direction: gap.flexDirection,
        x: second.left - (column ? first.left : first.right),
        y: second.top - (column ? first.bottom : first.top),
      },
    };
  });
}

export function measureMixed(page: Page) {
  return page.evaluate(() => {
    const byId = (id: string) => document.getElementById(id)!;
    const style = (id: string) => getComputedStyle(byId(id));
    const gap = (id: string) => {
      const [a, b] = Array.from(byId(id).children, child => child.getBoundingClientRect());
      return b.left - a.right;
    };
    const [a, b] = byId('trailing').children;
    const text = document.createRange();
    text.selectNodeContents(byId('text-gap').childNodes[1]);
    const textEnd = text.getBoundingClientRect().right;
    const [first, second] = byId('contents-gap').querySelectorAll('b');
    return {
      hide: getComputedStyle(byId('toggle-hide').children[0]).marginRight,
      show: getComputedStyle(byId('toggle-show').children[0]).marginRight,
      template: style('template').flexDirection,
      count: byId('template').childElementCount,
      implicit: style('responsive-parent').display,
      containerDisplay: style('container-display').display,
      spanDisplay: style('replace-class').display,
      direction: style('direction').flexDirection,
      lineOffset: b.getBoundingClientRect().top - a.getBoundingClientRect().top,
      comment: gap('comment'),
      combined: gap('combined'),
      margin: gap('margin'),
      mixed: style('mixed-alias').flexDirection,
      order: style('replace-order').order,
      afterText: byId('text-gap').children[1].getBoundingClientRect().left - textEnd,
      withinContents: second.getBoundingClientRect().left - first.getBoundingClientRect().right,
      fillMargin: style('fill-margin').marginLeft,
      runtimeOrder: style('runtime-order').order,
      implicitInline: style('implicit-inline').display,
      explicitInline: style('explicit-inline').display,
      trailingSpace:
        byId('positioned').getBoundingClientRect().right - byId('positioned').children[0].getBoundingClientRect().right,
      independent: style('independent').flexDirection,
    };
  });
}

export function measureGrid(page: Page) {
  return page.locator('#named-grid, #line-grid, #grid-flex, #grid-visibility').evaluateAll(grids =>
    grids.map(grid => {
      const style = getComputedStyle(grid);
      const parent = grid.getBoundingClientRect();
      return {
        display: style.display,
        areas: style.gridTemplateAreas,
        flow: style.gridAutoFlow,
        alignment: [style.alignContent, style.alignItems, style.justifyContent, style.justifyItems],
        items: Array.from(grid.children, item => {
          const css = getComputedStyle(item);
          const { x, y, width, height } = item.getBoundingClientRect();
          return [css.gridArea, css.justifySelf, css.alignSelf, x - parent.x, y - parent.y, width, height];
        }),
      };
    }),
  );
}

export function measurePrintDisplay(page: Page) {
  return page.evaluate(() => {
    const layout = document.getElementById('print-layout')!;
    return [
      ...Array.from(
        document.querySelectorAll('#screen-only, #print-only, #print-restore'),
        node => getComputedStyle(node).display,
      ),
      getComputedStyle(layout).flexDirection,
      getComputedStyle(layout.children[0]).display,
    ];
  });
}
