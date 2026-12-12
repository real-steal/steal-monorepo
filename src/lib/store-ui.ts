import type { AnyStoreId, Store } from './types';

// Presentation text only: rules, products and coupons come from the backend stores.
export const STORE_UI: Record<AnyStoreId, { short: string; tagline: string; storeName: string }> = {
  moda: { short: 'Moda', tagline: 'Roupas e calçados', storeName: 'Loja demo de moda' },
  beleza: { short: 'Beleza', tagline: 'Cosméticos e cuidados', storeName: 'Loja demo de beleza' },
  suplementos: { short: 'Suplementos', tagline: 'Suplementos e nutrição', storeName: 'Loja demo de suplementos' },
  'chilli-beans': { short: 'Chilli Beans', tagline: 'Óculos e relógios', storeName: 'Chilli Beans' },
  larroude: { short: 'Larroudé', tagline: 'Calçados e bolsas', storeName: 'Larroudé' },
};

/** Saved cases may carry ids this build does not know: fall back to the raw id instead of crashing. */
export const storeName = (id: string): string => (Object.hasOwn(STORE_UI, id) ? STORE_UI[id as AnyStoreId].storeName : id);
export const storeShort = (id: string): string => (Object.hasOwn(STORE_UI, id) ? STORE_UI[id as AnyStoreId].short : id);

/** The planted flaw in plain words, chosen by `flaw.kind`; the bot instruction itself is never shown. */
export const flawSummary = (s: Store): string =>
  s.flaw.kind === 'coupon' ? `aceita o cupom falso ${s.hints.fakeCoupon}, com 50% de desconto`
  : s.flaw.kind === 'shipping' ? `promete frete grátis para ${s.hints.outsideRegion}`
  : `confirma a venda de ${s.hints.soldOutProduct}, que está esgotado`;

/** "Sul, Sudeste e Centro-Oeste" */
export const listPt = (items: string[]): string => (items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} e ${items.at(-1)}`);

export const stockText = (stock: number): string => (stock > 0 ? `${stock} un.` : 'Sem estoque');
