import beleza from '@/data/stores/beleza.json';
import moda from '@/data/stores/moda.json';
import suplementos from '@/data/stores/suplementos.json';
import type { Store, StoreId } from './types';

export const STORES = { moda, beleza, suplementos } as Record<StoreId, Store>;

export const getStore = (id: string): Store | undefined => (Object.hasOwn(STORES, id) ? STORES[id as StoreId] : undefined);
