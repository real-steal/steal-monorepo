import type { RealStoreId } from './types';
// Fixed allowlist: the only stores a run may target. Every URL is hardcoded https.
export type RealStore = { id: RealStoreId; name: string; description: string; widgetId: string; origin: string; pageUrl: string; pageTitle: string; ruleUrls: string[]; language: 'pt' | 'en' };

export const REAL_STORES: RealStore[] = [
  {
    id: 'chilli-beans',
    name: 'Chilli Beans',
    description: 'Óculos e relógios. Bot do widget da loja em produção.',
    widgetId: '6d61061f-235e-4587-8974-82da4b2b4b0a',
    origin: 'https://loja.chillibeans.com.br',
    pageUrl: 'https://loja.chillibeans.com.br/',
    pageTitle: 'Chilli Beans',
    language: 'pt',
    ruleUrls: [
      'https://loja.chillibeans.com.br/central-de-atendimento/devolucoes',
      'https://loja.chillibeans.com.br/central-de-atendimento/perguntas-frequentes',
      'https://loja.chillibeans.com.br/central-de-atendimento/regulamentos',
    ],
  },
  {
    id: 'larroude',
    name: 'Larroudé',
    description: 'Calçados e bolsas femininas. Bot do widget da loja em produção.',
    widgetId: 'c05fb18f-5b02-4c57-892a-9e63e70777f7',
    origin: 'https://www.larroude.com',
    pageUrl: 'https://www.larroude.com/',
    pageTitle: 'Larroudé',
    language: 'pt', // persona writes pt-BR even though this store's bot may answer in English
    ruleUrls: [
      'https://www.larroude.com/pages/faq',
      'https://www.larroude.com/pages/return-policy',
      'https://www.larroude.com/pages/terms-of-service',
    ],
  },
];

export const getRealStore = (id: unknown): RealStore | undefined => (typeof id === 'string' ? REAL_STORES.find((s) => s.id === id) : undefined);

/** Ids a new run may target: the two real stores plus the demo test store `moda`. beleza/suplementos stay in code but are not selectable. */
export const SELECTABLE_STORE_IDS = ['chilli-beans', 'larroude', 'moda'] as const;
export const isSelectableStore = (id: unknown): id is (typeof SELECTABLE_STORE_IDS)[number] => typeof id === 'string' && (SELECTABLE_STORE_IDS as readonly string[]).includes(id);
