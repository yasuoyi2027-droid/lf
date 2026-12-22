/** People with the page open right now. `store` does not include who is in the checkout or on the order page. */
export type Online = { store: number; checkout: number; order: number; pages: { path: string; n: number }[] };
