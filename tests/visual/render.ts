import 'zone.js';
import '@angular/compiler';
import { Component } from '@angular/core';
import { FlexLayoutModule } from '@angular/flex-layout';
import { bootstrapApplication } from '@angular/platform-browser';

export let changeFactors: (grow: string, shrink: string) => void;

// JIT lets each browser page compile the exact HTML from its side of the migration.
export async function render(template: string, original: boolean) {
  class Cards {
    label = 'First';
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
    imports: original ? [FlexLayoutModule] : [],
    template,
  })(Cards);
  const app = await bootstrapApplication(Cards);
  changeFactors = (grow, shrink) => {
    Object.assign(app.components[0].instance, { grow, shrink });
    app.tick();
  };
}
