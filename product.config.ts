/** Everything a product changes first. Safe to import anywhere: no secrets here. */
export type Limits = { members: number; storageMb: number } & Record<string, number>;
export type Plan = {
  id: string;
  name: string;
  /** Shown to buyers. The amount charged is set in Stripe under the price id. */
  monthly: number;
  currency: string;
  /** Name of the environment variable that holds the Stripe price id. */
  stripePriceEnv?: string;
  limits: Limits;
};

export const product = {
  name: "Plainfirst",
  /** Short, lower case. Used for cookies and file names. */
  slug: "plainfirst",
  port: 5229,
  trialDays: 30,
  /** What a new workspace gets during its trial, and what a sample workspace gets. */
  trial: { id: "trial", name: "Free trial", monthly: 0, currency: "USD", limits: { members: 15, storageMb: 200, lines: 4, products: 500 } } as Plan,
  plans: [
    { id: "line", name: "One line", monthly: 149, currency: "USD", stripePriceEnv: "STRIPE_PRICE_LINE", limits: { members: 8, storageMb: 1000, lines: 1, products: 200 } },
    { id: "plant", name: "Plant", monthly: 299, currency: "USD", stripePriceEnv: "STRIPE_PRICE_PLANT", limits: { members: 40, storageMb: 5000, lines: 6, products: 2000 } },
  ] as Plan[],
  uploads: {
    maxMb: 10,
    /** Checked against the bytes of the file, not its name. */
    types: ["application/pdf", "image/png", "image/jpeg", "image/webp", "text/csv", "text/plain"],
  },
};
