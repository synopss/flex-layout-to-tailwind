import { transformTemplate } from '../src/converter/transform';
import { preview } from './preview';

const examples: Record<string, string> = {
  responsive: `<section fxLayout="row" fxLayout.xs="column"
         fxLayoutGap="16px">
  <div>Design</div>
  <div>Build</div>
  <div>Launch</div>
</section>`,
  order: `<section fxLayout="row" fxLayoutGap="8px">
  <div fxFlexOrder="3">Third</div>
  <div fxFlexOrder="1">First</div>
  <div fxFlexOrder="2">Second</div>
</section>`,
  visibility: `<nav fxLayout="row" fxLayoutGap="16px">
  <a>Home</a>
  <a fxHide.xs>Projects</a>
  <a>Profile</a>
</nav>`,
  bindings: `<section fxLayout="row" fxLayoutGap="10%">
  <div fxFlex="50" [fxGrow]="grow">Overview</div>
  <div fxFlex>Summary</div>
  <div fxHide.xs>Details</div>
</section>`,
  manual: `<section fxLayout="row" fxLayoutGap="12px">
  <div [fxFlex]="sidebarWidth">Sidebar</div>
  <div fxFlex>Content</div>
</section>`,
};

const input = document.querySelector<HTMLTextAreaElement>('#input')!;
const output = document.querySelector<HTMLElement>('#output')!;
const highlight = document.querySelector<HTMLElement>('#highlight')!;
const status = document.querySelector<HTMLElement>('#status')!;
const example = document.querySelector<HTMLSelectElement>('#example')!;
const copy = document.querySelector<HTMLButtonElement>('#copy')!;
const copyLabel = copy.querySelector('span')!;
const width = document.querySelector<HTMLInputElement>('#width')!;
const devices = document.querySelectorAll<HTMLButtonElement>('[data-size]');
const guide = document.querySelector('dialog')!;
const before = document.querySelector<HTMLElement>('#before')!;
const after = document.querySelector<HTMLElement>('#after')!;

// Highlight text nodes only. The output must remain inert, including scripts,
// external resources and malformed or incomplete input during editing.
function paint(panel: HTMLElement, code: string) {
  const fragment = document.createDocumentFragment();
  for (const token of code.split(/(<\/?[\w-]+|\/?>|"[^"\n]*"|'[^'\n]*'|[\w.[\]-]+)/g)) {
    if (!token) continue;
    const span = document.createElement('span');
    span.textContent = token;
    if (/^['"]/.test(token)) span.className = 'value';
    else if (/^[<>/]/.test(token)) span.className = 'tag';
    else if (/^(?:fx|gd|\[|class$)/.test(token)) span.className = 'attribute';
    fragment.append(span);
  }
  panel.replaceChildren(fragment);
}

function draw() {
  const size = width.valueAsNumber;
  document.querySelector('output')!.textContent = size + ' px';
  for (const device of devices) device.setAttribute('aria-pressed', String(device.dataset.size === width.value));
  preview(before, input.value, size);
  preview(after, output.textContent ?? '', size);
}

function update() {
  const html = input.value;
  paint(highlight, html + '\n');
  highlight.scrollTop = input.scrollTop;
  copyLabel.textContent = 'Copy HTML';
  try {
    const { html: migrated, warnings } = transformTemplate(html);
    paint(output, migrated);
    const message = !html.trim() ? 'Waiting for HTML' : html === migrated ? 'No changes' : 'Converted';
    status.textContent = warnings.length ? 'Review manually · ' + warnings.join(' · ') : message;
    status.classList.toggle('warning', warnings.length > 0);
    copy.disabled = !migrated.trim();
    draw();
  } catch {
    status.textContent = 'Could not convert this template. Check the markup and try again.';
    status.classList.add('warning');
    copy.disabled = true;
    output.replaceChildren();
    before.replaceChildren();
    after.replaceChildren();
  }
}

function reset() {
  input.value = examples[example.value];
  input.scrollTop = output.scrollTop = 0;
  update();
}

input.addEventListener('input', update);
input.addEventListener('scroll', () => (highlight.scrollTop = input.scrollTop));
example.addEventListener('change', reset);
document.querySelector('#reset')!.addEventListener('click', reset);
document.querySelector('#guide')!.addEventListener('click', () => guide.showModal());
width.addEventListener('input', draw);
for (const device of devices) {
  device.addEventListener('click', () => {
    width.value = device.dataset.size!;
    draw();
  });
}

let feedback: number;
copy.addEventListener('click', async () => {
  clearTimeout(feedback);
  try {
    await navigator.clipboard.writeText(output.textContent ?? '');
    copyLabel.textContent = 'Copied!';
  } catch {
    const range = document.createRange();
    range.selectNodeContents(output);
    window.getSelection()?.removeAllRanges();
    window.getSelection()?.addRange(range);
    copyLabel.textContent = 'Press Ctrl/Cmd+C';
  }
  feedback = window.setTimeout(() => (copyLabel.textContent = 'Copy HTML'), 2300);
});

reset();
