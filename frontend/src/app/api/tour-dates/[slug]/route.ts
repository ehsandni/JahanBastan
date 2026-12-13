import { apiGet, ApiError } from "@/lib/api/client";
import { normalizePublicSlug } from "@/lib/public-slug-path";
import { publicTourDates, type TourDatesSource } from "@/lib/public-tour-dates";

export const dynamic = "force-dynamic";

export async function GET(_request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const slug = normalizePublicSlug((await params).slug);
  const headers = { "Cache-Control": "no-store, max-age=0" };
  if (!slug || slug.length > 512 || /[\\/]/.test(slug) || slug === "." || slug === "..") {
    return Response.json({ detail: "Invalid tour address" }, { status: 400, headers });
  }
  try {
    const tour = await apiGet<TourDatesSource>(`/tours/${encodeURIComponent(slug)}`, { cache: "no-store" });
    return Response.json({ ranges: publicTourDates(tour) }, { headers });
  } catch (error) {
    return Response.json({ detail: "Tour dates are temporarily unavailable" }, {
      status: error instanceof ApiError && error.status === 404 ? 404 : 502, headers,
    });
  }
}
