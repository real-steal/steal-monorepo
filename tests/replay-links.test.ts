import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import RunView from '@/components/RunView';
import SiteNav from '@/components/SiteNav';

describe('replay links', () => {
  it('SiteNav has a Replay link outside the hidden nav__links', () => {
    const html = renderToStaticMarkup(createElement(SiteNav));
    const outside = html.replace(/<nav class="nav__links"[\s\S]*?<\/nav>/, '');
    expect(outside).toContain('href="/replay"');
    expect(outside).toContain('Replay');
  });
  it('the start-failure card offers the recorded replay', () => {
    const html = renderToStaticMarkup(createElement(RunView, { storeId: 'moda', personaId: 'cacador', events: [], status: 'error', problem: 'Erro no servidor.', actions: null }));
    expect(html).toContain('Não foi possível abrir o teste.');
    expect(html).toContain('href="/replay"');
    expect(html).toContain('Ver replay gravado');
  });
});
