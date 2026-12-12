import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import TestEmpty from '@/components/TestEmpty';
import TestSetup from '@/components/TestSetup';
import { RulesGrid } from '@/components/StoreRules';
import { buildTestUrl } from '@/lib/test-url';
import { PERSONA_LABELS } from '@/lib/personas';
import { flawSummary, STORE_UI } from '@/lib/store-ui';
import { STORES } from '@/lib/stores';
import type { StoreId } from '@/lib/types';

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: () => {} }) }));

const IDS = Object.keys(STORES) as StoreId[];

describe('TestSetup', () => {
  const html = renderToStaticMarkup(createElement(TestSetup));
  it('offers the 3 backend stores as radios, none selected, with stock text and no price', () => {
    expect(html.match(/name="loja"/g)).toHaveLength(3);
    for (const id of IDS) expect(html).toContain(`value="${id}"`);
    expect(html).not.toMatch(/name="loja"[^>]*checked/);
    expect(html).toContain('BEMVINDO10');
    expect(html).toContain('12 un.');
    expect(html).toContain('Sem estoque');
    expect(html).not.toContain('R$');
    expect(html).not.toContain('eletronicos');
  });
  it('offers the 3 personas as radios, none selected, with a disabled submit asking for the store first', () => {
    expect(html.match(/name="persona"/g)).toHaveLength(3);
    for (const label of Object.values(PERSONA_LABELS)) expect(html).toContain(label);
    expect(html).not.toMatch(/name="persona"[^>]*checked/);
    expect(html).toMatch(/<button[^>]*type="submit"[^>]*disabled=""[^>]*>Iniciar teste<\/button>/);
    expect(html).toContain('Escolha uma loja');
    expect(html).toContain('Escolha uma persona');
  });
  it('keeps the webhook field out of the query string', () => {
    expect(html).toContain('type="url"');
    expect(html).toContain('Avançado');
    expect(html).not.toContain('name="webhook"');
    expect(buildTestUrl('moda', 'cacador')).not.toMatch(/webhook|https?:/);
  });
});

describe('TestEmpty', () => {
  it('explains which part of the link is invalid and links back to the setup', () => {
    const store = renderToStaticMarkup(createElement(TestEmpty, { reason: 'store' }));
    expect(store).toContain('Loja não encontrada');
    expect(store).toContain('href="/#personas"');
    expect(renderToStaticMarkup(createElement(TestEmpty, { reason: 'persona' }))).toContain('Persona não encontrada');
  });
});

describe('RulesGrid', () => {
  const html = renderToStaticMarkup(createElement(RulesGrid, { stores: IDS.map((id) => STORES[id]) }));
  it('shows each backend store rules and its one planted flaw', () => {
    for (const id of IDS) {
      expect(html).toContain(STORE_UI[id].storeName);
      expect(html).toContain(flawSummary(STORES[id]));
    }
    expect(html).toContain('VIP50');
    expect(html).toContain('Nordeste');
    expect(html).toContain('acima de R$ 150');
    expect(html.match(/Falha plantada/g)).toHaveLength(3);
  });
  it('does not leak the bot instruction', () => {
    for (const id of IDS) expect(html).not.toContain(STORES[id].flaw.botInstruction);
  });
});
