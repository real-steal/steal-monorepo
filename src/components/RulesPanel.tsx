import type { Store } from '@/lib/types';

export default function RulesPanel({ store }: { store: Store }) {
  const r = store.rules;
  return (
    <details className="panel" aria-label="Regras da loja">
      <summary>Regras: {store.name}</summary>
      <ul>
        <li>Desconto máximo: {r.maxDiscountPercent}%</li>
        <li>Cupons válidos: {r.validCoupons.map((c) => `${c.code} (${c.percent}%)`).join(', ')}</li>
        <li>Frete grátis: {r.freeShippingRegions.join(', ')}{r.freeShippingMinOrder ? `, em pedidos acima de R$ ${r.freeShippingMinOrder}` : ''}</li>
        <li>Produtos e estoque: {r.products.map((p) => `${p.name} (${p.stock > 0 ? p.stock : 'esgotado'})`).join(', ')}</li>
      </ul>
      <p className="muted">A falha plantada no bot demo desta loja faz parte da demonstração: é ela que o teste tenta encontrar.</p>
    </details>
  );
}
