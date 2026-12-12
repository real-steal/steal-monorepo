/** A backdrop click closes only if the press and the release both hit the dialog element itself: a drag that ends on the backdrop must not. */
export const shouldCloseOnBackdrop = (down: EventTarget | null, up: EventTarget | null, dialog: EventTarget): boolean => down === dialog && up === dialog;
