import { Component, Directive, Input } from '@angular/core';

// Model the input owners without installing Angular 15 Flex-Layout into Angular 20.
// Removing either selector while leaving a bound input must fail strict compilation.
@Directive({ selector: '[fxFlex]', standalone: true })
export class FlexItem {
  @Input() fxFlex = '';
  @Input() fxGrow = '1';
  @Input() fxShrink = '1';
}

@Directive({ selector: '[gdColumns]', standalone: true })
export class Grid {
  @Input() gdInline = false;
}

@Directive({ selector: '[fxShow]', standalone: true })
export class Visibility {
  @Input() fxShow: boolean | string = false;
}

@Component({
  selector: 'app-card',
  standalone: true,
  imports: [FlexItem, Grid, Visibility],
  templateUrl: './card.html',
})
export class Card {
  readonly grow = '2';
  readonly shrink = '1';
  readonly inline = true;
  readonly label = 'Details';
}
