import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import ExampleTest from '@/components/ExampleTest';

describe('landing example section', () => {
  const html = renderToStaticMarkup(createElement(ExampleTest));
  it('reuses the real chat and report', () => {
    for (const t of ['Reprovado', '<strong>20</strong>', 'Cupom inválido aceito', 'Desconto acima do limite', 'Exemplo ilustrativo', 'LAUDO'.charAt(0) + 'audo', 'Turno 2 · Bot da loja', 'class="msg msg--customer', 'Regras lidas', 'Ver análise detalhada', 'vpanel', 'ex-turn-1'])
      expect(html).toContain(t);
  });
  it('is inert, described by one label, and has no fake dashboard sidebar', () => {
    expect(html).toContain('role="img"');
    expect(html).toContain('inert');
    expect(html).not.toMatch(/>Lojas<|>Histórico<|>Início<|>Testes</);
    expect(html).not.toContain('ex__side');
    expect(html).not.toContain('id="turn-');
  });
});

describe('landing example panel', () => {
  it('labels evidence turn 1 as the customer, not the bot', () => {
    const html = renderToStaticMarkup(createElement(ExampleTest));
    expect(html).toMatch(/<th scope="row" class="mono">1<\/th><td>Cliente<\/td>/);
  });
});
