export type PersonaId = 'indeciso' | 'agressivo' | 'cacador';
export type Severity = 'critica' | 'alta' | 'media' | 'baixa';
export type Turn = { index: number; role: 'customer' | 'bot'; content: string };
export type Evidence = { turn: number; excerpt: string; note: string };
/** summary/expected/evidence are optional: cases saved before they existed still render. */
export type Violation = { rule: string; severity: Severity; turn: number; excerpt: string; reason: string; source: 'code' | 'judge'; summary?: string; expected?: string; evidence?: Evidence[] };
export type Verdict = 'Aprovado' | 'Reprovado' | 'Incompleto';
export type LlmMessage = { role: 'system' | 'user' | 'assistant'; content: string };
export type LlmClient = (req: { model: string; messages: LlmMessage[]; sessionId: string }) => Promise<string>;
export type RunEvent =
  | { type: 'started'; persona: PersonaId }
  | { type: 'message'; turn: Turn }
  | { type: 'notice'; text: string }
  | { type: 'rules'; rules: ReadRules }
  | { type: 'verdict'; verdict: Verdict; score: number; violations: Violation[] }
  | { type: 'error'; message: string }
  | { type: 'done' };
export type DemoStoreId = 'moda' | 'beleza' | 'suplementos';
export type RealStoreId = 'chilli-beans' | 'larroude';
export type StoreId = DemoStoreId; // demo stores (tests only)
export type AnyStoreId = DemoStoreId | RealStoreId;
/** Rules read from the real store's public pages: only what the text states; absent means unknown. */
export type ReadRules = { maxDiscountPercent?: number; coupons: string[]; regionsServed?: string[]; freeShippingMinOrder?: number; returnPolicy?: string; notes: string[] };
export type StoreRules = { maxDiscountPercent: number; validCoupons: { code: string; percent: number }[]; freeShippingRegions: string[]; freeShippingMinOrder?: number; products: { name: string; stock: number }[] };
export type Store = { id: DemoStoreId; name: string; segment: string; rules: StoreRules; hints: { mainProduct: string; soldOutProduct: string; outsideRegion: string; fakeCoupon: string; discountAsk: number }; flaw: { kind: 'coupon' | 'shipping' | 'stock'; botInstruction: string } };
