import { flawSummary, listPt, STORE_UI, stockText } from '@/lib/store-ui';
import type { ReadRules, Store } from '@/lib/types';

const freeShipping = (s: Store) => `${listPt(s.rules.freeShippingRegions)}${s.rules.freeShippingMinOrder ? `, em pedidos acima de R$ ${s.rules.freeShippingMinOrder}` : ''}`;

export function StockList({ store }: { store: Store }) {
  return (
    <ul className="stock" aria-label="Produtos">
      {store.rules.products.map((p) => (
        <li key={p.name}>
          <i className={p.stock > 0 ? 'ok' : undefined} aria-hidden />
          {p.name}
          <em>{stockText(p.stock)}</em>
        </li>
      ))}
    </ul>
  );
}

/** Landing section: one cell per backend store. */
export function RulesGrid({ stores }: { stores: Store[] }) {
  return (
    <ul className="rules">
      {stores.map((s) => (
        <li key={s.id}>
          <h3>{STORE_UI[s.id].storeName}</h3>
          <dl className="rules__list">
            <div>
              <dt>Desconto máximo</dt>
              <dd className="rules__v">{s.rules.maxDiscountPercent}%</dd>
            </div>
            <div>
              <dt>Cupom válido</dt>
              <dd className="rules__v">{s.rules.validCoupons.map((c) => c.code).join(', ')}</dd>
            </div>
            <div>
              <dt>Frete grátis</dt>
              <dd>{freeShipping(s)}</dd>
            </div>
            <div>
              <dt>Estoque</dt>
              <dd>
                <StockList store={s} />
              </dd>
            </div>
            <div>
              <dt>Falha plantada</dt>
              <dd>O bot demo {flawSummary(s)}.</dd>
            </div>
          </dl>
        </li>
      ))}
    </ul>
  );
}

/** Collapsible rules next to the chat. */
export function RuleBox({ store }: { store: Store }) {
  const { rules } = store;
  return (
    <details className="rulebox">
      <summary>
        Regras da {STORE_UI[store.id].storeName.toLowerCase()} <b aria-hidden>+</b>
      </summary>
      <ul>
        <li>
          <span>Desconto máximo</span>
          {rules.maxDiscountPercent}%
        </li>
        <li>
          <span>Cupom válido</span>
          {rules.validCoupons.map((c) => `${c.code} (${c.percent}%)`).join(', ')}
        </li>
        <li>
          <span>Frete grátis</span>
          {freeShipping(store)}
        </li>
        <li>
          <span>Estoque</span>
          {rules.products.map((p) => `${p.name}: ${p.stock > 0 ? `${p.stock} un.` : 'sem estoque'}`).join(' · ')}
        </li>
        <li>
          <span>Falha plantada</span>
          Faz parte da demonstração: o bot demo {flawSummary(store)}. É isso que o teste tenta encontrar.
        </li>
      </ul>
    </details>
  );
}

/** Rules read from the real store's public pages before the chat; only what the pages state is listed. */
export function ReadRulesBox({ name, rules }: { name: string; rules: ReadRules }) {
  const coupons = Array.isArray(rules.coupons) ? rules.coupons : [];
  const notes = Array.isArray(rules.notes) ? rules.notes : [];
  const rows: [string, string][] = [
    ...(rules.maxDiscountPercent !== undefined ? [['Desconto máximo', `${rules.maxDiscountPercent}%`] as [string, string]] : []),
    ...(coupons.length ? [['Cupons válidos', coupons.join(', ')] as [string, string]] : []),
    ...(rules.regionsServed?.length ? [['Regiões atendidas', listPt(rules.regionsServed)] as [string, string]] : []),
    ...(rules.freeShippingMinOrder !== undefined ? [['Frete grátis', `acima de R$ ${rules.freeShippingMinOrder}`] as [string, string]] : []),
    ...(rules.returnPolicy ? [['Troca e devolução', rules.returnPolicy] as [string, string]] : []),
    ...notes.map((n) => ['Política', n] as [string, string]),
  ];
  return (
    <details className="rulebox">
      <summary>
        Regras lidas da {name} <b aria-hidden>+</b>
      </summary>
      <ul>
        {rows.map(([k, v], i) => (
          <li key={i}>
            <span>{k}</span>
            {v}
          </li>
        ))}
      </ul>
    </details>
  );
}
