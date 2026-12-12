import { readFileSync } from 'node:fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import Home from '@/app/page';
import Report from '@/components/Report';
import RunView from '@/components/RunView';
import SiteNav from '@/components/SiteNav';

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: () => {} }) }));

const css = readFileSync('src/app/globals.css', 'utf8');
const token = (name: string) => Number(new RegExp(`--${name}:\\s*(\\d+)px`).exec(css)?.[1]);
const gapOf = (block: string) => {
  const m = /gap:\s*var\(--(space-\d+)\)/.exec(block);
  return m ? token(m[1]) : NaN;
};

describe('.actions spacing (CSS)', () => {
  const base = /\n\.actions \{([^}]*)\}/.exec(css)?.[1] ?? '';
  const wide = /@media \(min-width: 900px\) \{ \.actions \{([^}]*)\} \}/.exec(css)?.[1] ?? '';
  it('is a wrapping flex row with a gap of at least 12px', () => {
    expect(base).toMatch(/display:\s*flex/);
    expect(base).toMatch(/flex-wrap:\s*wrap/);
    expect(gapOf(base)).toBeGreaterThanOrEqual(12);
  });
  it('widens to at least 16px from 900px', () => expect(gapOf(wide)).toBeGreaterThanOrEqual(16));
  it('keeps the small button at 40px or more', () => expect(css).toMatch(/\.pill--sm \{ min-height: 40px/));
});

describe('nav links spacing', () => {
  const rule = (re: RegExp) => re.exec(css)?.[1] ?? '';
  it('are at least 40px tall with a 16px gap from 900px', () => {
    expect(Number(/min-height:\s*(\d+)px/.exec(rule(/\.nav__links a \{([^}]*)\}/))?.[1])).toBeGreaterThanOrEqual(40);
    expect(gapOf(rule(/min-width: 900px\) \{ \.nav__links \{([^}]*)\}/))).toBeGreaterThanOrEqual(16);
  });
  it('no later rule overrides the .actions gap for the hero CTA', () => {
    expect(rule(/\n\.hero__cta \{([^}]*)\}/)).not.toMatch(/gap/);
  });
});

describe('every button group uses .actions', () => {
  const noop = () => {};
  it('nav, hero and run toolbar', () => {
    expect(renderToStaticMarkup(createElement(SiteNav))).toMatch(/class="nav__cta actions"/);
    expect(renderToStaticMarkup(createElement(Home))).toMatch(/class="hero__cta actions/);
    expect(renderToStaticMarkup(createElement(RunView, { storeId: 'moda', personaId: 'cacador', events: [], status: 'running', actions: 'x' }))).toMatch(/<div class="actions"><span class="status"/);
  });
  it('failure and incomplete cards', () => {
    const failed = renderToStaticMarkup(createElement(RunView, { storeId: 'moda', personaId: 'cacador', events: [], status: 'error', problem: 'p', actions: null, restart: 'r' }));
    expect(failed).toMatch(/<div class="actions">r<a/);
    const incomplete = renderToStaticMarkup(createElement(Report, { events: [{ type: 'error', message: 'm' }], status: 'error', selectedTurn: null, onSelectTurn: noop, restart: 'r' }));
    expect(incomplete).toMatch(/<div class="actions">r<a/);
  });
});
