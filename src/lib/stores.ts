import beleza from '@/data/stores/beleza.json';
import moda from '@/data/stores/moda.json';
import suplementos from '@/data/stores/suplementos.json';
import type { DemoStoreId, Store } from './types';

// Demo stores stay in code for tests only; they are not selectable for new runs.
export const STORES = { moda, beleza, suplementos } as Record<DemoStoreId, Store>;

export const getStore = (id: string): Store | undefined => (Object.hasOwn(STORES, id) ? STORES[id as DemoStoreId] : undefined);
