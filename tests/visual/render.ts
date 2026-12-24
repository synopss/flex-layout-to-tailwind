import 'zone.js';
import '@angular/compiler';
import { Component } from '@angular/core';
import { FlexLayoutModule } from '@angular/flex-layout';
import { bootstrapApplication } from '@angular/platform-browser';

// JIT lets each browser page compile the exact HTML from its side of the migration.
export async function render(template: string, original: boolean) {
  class Cards {
    label = 'First';
  }
  Component({
    selector: 'app-root',
    standalone: true,
    imports: original ? [FlexLayoutModule] : [],
    template,
  })(Cards);
  await bootstrapApplication(Cards);
}
