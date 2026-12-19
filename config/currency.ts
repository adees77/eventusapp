/**
 * Currencies an admin may type an amount in. The platform keeps every amount in som (KGS); an amount
 * in another currency is converted at these reference rates (som per 1 unit) when it is saved.
 * Update the rates here when they drift.
 */
export const CURRENCIES = [
  { code: "KGS", sign: "сом", perUnit: 1 },
  { code: "USD", sign: "$", perUnit: 87 },
  { code: "EUR", sign: "€", perUnit: 100 },
  { code: "RUB", sign: "₽", perUnit: 1.1 },
  { code: "KZT", sign: "₸", perUnit: 0.17 },
  { code: "UZS", sign: "сўм", perUnit: 0.0069 },
] as const;

export type CurrencyCode = (typeof CURRENCIES)[number]["code"];

export const toSom = (amount: number, code: CurrencyCode) => Math.round(amount * (CURRENCIES.find((c) => c.code === code)?.perUnit ?? 1));
