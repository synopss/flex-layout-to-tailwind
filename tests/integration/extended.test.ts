import { expect, test } from 'vitest';
import { project } from './project';

test.for(['src.xs', '[ngClass.lt-lg]', 'bind-ngStyle.md', ''])(
  'retains Flex-Layout only for a remaining responsive input "%s"',
  (input, t) => {
    const pkg = JSON.stringify({ dependencies: { '@angular/flex-layout': '15.0.0-beta.42' } });
    const extra = input ? ` ${input}="privateValue"` : '';
    const html = `<img src="photo.jpg" [ngClass]="classes" [ngStyle]="styles"${extra}>`;
    const { read, migrate } = project(t, {
      'package.json': pkg,
      'src/card.html': html,
      'src/styles.css': '',
    });

    const preview = JSON.parse(migrate('.', 0, '--dry-run', '--json', '--skip-install'));
    expect(read('package.json')).toBe(pkg);
    expect(JSON.stringify(preview)).not.toContain('privateValue');
    const result = JSON.parse(migrate('.', 0, '--json', '--skip-install'));
    expect(result.warnings).toEqual(preview.warnings);
    expect(result.changes).toEqual(preview.changes);
    expect(read('src/card.html')).toBe(html);
    const dependency = JSON.parse(read('package.json')).dependencies['@angular/flex-layout'];
    if (input) {
      expect(result.warnings).toContain(`src/card.html: Manual migration required for ${input}`);
      expect(dependency).toBe('15.0.0-beta.42');
    } else {
      expect(dependency).toBeUndefined();
    }
    expect(JSON.parse(migrate('.', 0, '--json', '--skip-install')).changes).toEqual([]);
  },
);
