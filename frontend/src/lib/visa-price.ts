export type VisaPricePart = { amount: string | number; currency: string };

/** Components are additive, not alternative offers or currency conversions. */
export function visaPriceParts(basePrice: string | null, currency: string, components?: VisaPricePart[] | null): VisaPricePart[] {
  const parts = components?.length ? components : basePrice !== null ? [{ amount: basePrice, currency }] : [];
  // Never publish a partial total when any component is missing or invalid.
  if (parts.some(part => !String(part.amount ?? "").trim() || !Number.isFinite(Number(part.amount)) || Number(part.amount) < 0 || !part.currency?.trim())) return [];
  return parts.map(part => ({ amount: part.amount, currency: part.currency.trim().toUpperCase() }));
}
