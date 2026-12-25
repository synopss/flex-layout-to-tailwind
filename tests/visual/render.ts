import 'zone.js';
import '@angular/compiler';
import { CommonModule } from '@angular/common';
import { Component } from '@angular/core';
import { FlexLayoutModule } from '@angular/flex-layout';
import { bootstrapApplication } from '@angular/platform-browser';

export let setHidden: (hidden: boolean) => void;
export let changeFactors: (grow: string, shrink: string) => void;

// JIT lets each browser page compile the exact HTML from its side of the migration.
export async function render(template: string, withDirectives: boolean) {
  class Cards {
    label = 'First';
    orderClass = 'order-8';
    hidden = true;
    falseText = 'false';
    emptyText = '';
    inline = true;
    grow = '2';
    shrink = '1';
  }
  Component({
    selector: 'app-root',
    standalone: true,
    imports: withDirectives ? [CommonModule, FlexLayoutModule] : [],
    template,
  })(Cards);
  const app = await bootstrapApplication(Cards);
  setHidden = hidden => {
    app.components[0].instance.hidden = hidden;
    app.tick();
  };
  changeFactors = (grow, shrink) => {
    Object.assign(app.components[0].instance, { grow, shrink });
    app.tick();
  };
}
