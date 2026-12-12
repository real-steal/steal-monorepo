import { readdirSync, readFileSync, existsSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import RunView from '@/components/RunView';
import SiteNav from '@/components/SiteNav';
import Home from '@/app/page';

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: () => {} }) }));
const walk = (d: string): string[] => readdirSync(d).flatMap((f) => (statSync(join(d, f)).isDirectory() ? walk(join(d, f)) : [join(d, f)]));

describe('replay is gone', () => {
  it('has no /replay route or recorded file', () => {
    expect(existsSync('src/app/replay')).toBe(false);
    expect(existsSync('replays')).toBe(false);
  });
  it('no source file links to /replay', () => {
    for (const f of walk('src').filter((x) => /\.(tsx?|css)$/.test(x))) expect(readFileSync(f, 'utf8'), f).not.toMatch(/["'`]\/replay/);
  });
  it('rendered screens have no replay link', () => {
    const html = [
      renderToStaticMarkup(createElement(SiteNav)),
      renderToStaticMarkup(createElement(Home)),
      renderToStaticMarkup(createElement(RunView, { storeId: 'moda', personaId: 'cacador', events: [], status: 'error', problem: 'x', actions: null })),
    ].join('');
    expect(html).not.toMatch(/replay/i);
    expect(html).toContain('Montar outro teste');
  });
});
