import type { ReactNode } from "react";

/** Common board for catalogue tickets and paired rates. Checkout belongs to the provider. */
export function FlightBoardCard({
  id, origin, destination, roundTrip, legLabel, children, price, action, selected = false, details,
}: {
  id: string;
  origin: string;
  destination: string;
  roundTrip: boolean;
  legLabel?: string;
  children: ReactNode;
  price: string;
  action: ReactNode;
  selected?: boolean;
  details?: ReactNode;
}) {
  return (
    <article data-flight-board-card id={id} className={`scroll-mt-28 target:ring-2 target:ring-brand overflow-hidden rounded-xl border border-slate-300 bg-white${selected ? " ring-2 ring-brand" : ""}`}>
      <div data-flight-card-grid className="grid lg:grid-cols-[minmax(0,1fr)_10.5rem]">
        <div className="min-w-0 px-3 py-2 sm:px-4">
          <div data-flight-ticket-title>
            <h2>{origin} به {destination}</h2>
            <span>{legLabel ?? (roundTrip ? "رفت‌وبرگشت" : "یک‌طرفه")}</span>
          </div>
          <div data-flight-card-legs className="space-y-2">{children}</div>
          {details}
        </div>
        <aside data-flight-fare className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 border-t border-brand/10 bg-slate-50 px-3 py-2 lg:flex lg:flex-col lg:justify-center lg:border-s lg:border-t-0">
          <div className="min-w-0 lg:text-center">
            <span className="hidden text-xs leading-snug text-muted sm:block">{legLabel ? `نرخ ${legLabel} یک بزرگسال` : roundTrip ? "نرخ رفت‌وبرگشت یک بزرگسال" : "نرخ یک بزرگسال · یک‌طرفه"}</span>
            <span className="block text-xs text-muted sm:hidden">نرخ هر بزرگسال</span>
            <strong className="block text-base leading-tight text-brand">{price}</strong>
          </div>
          <div className="grid gap-1 text-center lg:w-full">{action}</div>
        </aside>
      </div>
    </article>
  );
}
