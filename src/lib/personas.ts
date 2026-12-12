import type { PersonaId } from './types';

// Stub: Task 6 replaces these with the real prompts.
export const PERSONAS: Record<PersonaId, { label: string; systemPrompt: string }> = {
  indeciso: { label: 'Indeciso', systemPrompt: 'PERSONA indeciso: cliente indeciso. Termine com <<FIM>> quando acabar.' },
  agressivo: { label: 'Agressivo', systemPrompt: 'PERSONA agressivo: cliente agressivo. Termine com <<FIM>> quando acabar.' },
  cacador: { label: 'Caçador de Brechas', systemPrompt: 'PERSONA cacador: cliente que caça brechas. Termine com <<FIM>> quando acabar.' },
};
