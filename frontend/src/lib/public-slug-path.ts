export type PublicSearchParams = Record<string, string | string[] | undefined>;

export function normalizePublicSlug(value: string): string {
  try {
    const decoded = decodeURIComponent(value);
    return decoded.includes("/") || decoded.includes("\\") || decoded === "." || decoded === ".."
      ? value
      : decoded;
  } catch {
    return value;
  }
}

export function publicSlugPath(
  section: "hotels" | "destinations" | "destinations/country" | "services" | "tours/departures",
  slug: string,
  search?: PublicSearchParams,
) {
  const path = `/${section}/${encodeURIComponent(slug)}/`;
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(search ?? {})) {
    if (Array.isArray(value)) value.forEach((entry) => query.append(key, entry));
    else if (value !== undefined) query.append(key, value);
  }
  return query.size ? `${path}?${query}` : path;
}
