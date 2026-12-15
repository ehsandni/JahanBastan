import flightTicketStyles from "@/components/content/tour-flight-tickets.module.css";
import flightPreviewStyles from "@/components/search/mobile-flight-preview.module.css";
import { MobileFlightRoute } from "@/components/content/mobile-flight-route";
import { formatTravelDuration, formatDurationMinutes } from "@/lib/travel-duration";
import { toPersianDigits } from "@/lib/persian-number";
import Image from "next/image";
import tourStyles from "@/components/content/structured-tour-content.module.css";
import { formatPersianDate, isoToJalaliInput } from "@/lib/persian-date";
import { PUBLIC_API_BASE_URL } from "@/lib/api/client";

const airportLabel = (name?: string | null, code?: string | null) => {
  return [name, code ? `(${code})` : null].filter(Boolean).join(" ");
};

export type TourFlight = {
  key: string;
  title: string;
  date: string | null;
  originCity?: string | null;
  destinationCity?: string | null;
  originAirport?: string | null;
  originAirportCode?: string | null;
  destinationAirport?: string | null;
  destinationAirportCode?: string | null;
  airline?: string | null;
  airlineLogoImageId?: number | null;
  number?: string | null;
  departureTime?: string | null;
  arrivalTime?: string | null;
  durationMinutes?: number | null;
  baggageAllowanceKg?: number | null;
  aircraftName?: string | null;
  travelClass?: string | null;
};

export function TourFlightList({ flights }: { flights: TourFlight[] }) {
  return (
    <>
    <article className={`${flightPreviewStyles.card} ${flightTicketStyles.mobile}`} aria-label="اطلاعات پرواز رفت و برگشت" dir="rtl">
      {flights.map((flight) => <MobileFlightRoute
        key={flight.key}
        label={flight.title}
        date={flight.date ? toPersianDigits(isoToJalaliInput(flight.date).replace(/\/0/g, "/")) : undefined}
        carrier={flight.airline || "شرکت هواپیمایی"}
        logo={flight.airlineLogoImageId ? `${PUBLIC_API_BASE_URL}/media/${flight.airlineLogoImageId}` : undefined}
        flightNumber={flight.number}
        cabin={flight.travelClass}
        aircraft={flight.aircraftName}
        duration={(flight.durationMinutes != null ? formatDurationMinutes(flight.durationMinutes) : formatTravelDuration(flight.departureTime, flight.arrivalTime)) ?? undefined}
        baggage={flight.baggageAllowanceKg != null ? `${flight.baggageAllowanceKg.toLocaleString("fa-IR")} کیلوگرم` : undefined}
        origin={{ dateTime: flight.date ?? undefined, city: flight.originCity || "مبدأ", code: flight.originAirportCode, airport: flight.originAirport, time: flight.departureTime ? toPersianDigits(flight.departureTime.slice(0, 5)) : "—" }}
        destination={{ city: flight.destinationCity || "مقصد", code: flight.destinationAirportCode, airport: flight.destinationAirport, time: flight.arrivalTime ? toPersianDigits(flight.arrivalTime.slice(0, 5)) : "—" }}
      />)}
    </article>
    <div className={flightTicketStyles.desktop}>
    <section className="grid gap-2 md:grid-cols-2" aria-label="اطلاعات پرواز رفت و برگشت">
      <h2 className="text-sm font-black text-brand md:col-span-2">پروازهای رفت و برگشت</h2>
      {flights.map((flight) => {
        const time = [flight.departureTime?.slice(0, 5), flight.arrivalTime?.slice(0, 5)]
          .filter(Boolean)
          .join(" تا ");
        return (
          <article className={tourStyles.flightTicket} dir="rtl" key={flight.key}>
            <div className={tourStyles.ticketRoute}>
              <h3 aria-label={`از ${flight.originCity || "مبدأ"} به ${flight.destinationCity || "مقصد"}`}>
                <bdi>{flight.originCity || "مبدأ"}</bdi>
                <span aria-hidden="true">←</span>
                <bdi>{flight.destinationCity || "مقصد"}</bdi>
              </h3>
              {flight.airline || flight.airlineLogoImageId ? (
                <div className={tourStyles.ticketAirline}>
                  {flight.airlineLogoImageId ? (
                    <Image unoptimized alt={flight.airline ? "" : "لوگوی ایرلاین"} height={40} width={64}
                      src={`${PUBLIC_API_BASE_URL}/media/${flight.airlineLogoImageId}`} />
                  ) : null}
                  {flight.airline && <span>{flight.airline}</span>}
                </div>
              ) : null}
              <dl className={tourStyles.ticketFacts}>
              {time ? <Fact label="ساعت" value={time} /> : null}
              {flight.originAirport || flight.originAirportCode ? <Fact label="فرودگاه مبدأ" value={airportLabel(flight.originAirport, flight.originAirportCode)} /> : null}
              {flight.destinationAirport || flight.destinationAirportCode ? <Fact label="فرودگاه مقصد" value={airportLabel(flight.destinationAirport, flight.destinationAirportCode)} /> : null}
              {flight.baggageAllowanceKg != null ? <Fact label="بار مجاز" value={`${flight.baggageAllowanceKg.toLocaleString("fa-IR")} کیلوگرم`} /> : null}
              {flight.aircraftName ? <Fact label="هواپیما" value={flight.aircraftName} /> : null}
              {flight.travelClass ? <Fact label="کلاس پرواز" value={flight.travelClass} /> : null}
              </dl>
            </div>
            <div className={tourStyles.ticketStub}>
              <span className={tourStyles.ticketDirection}>{flight.title}</span>
              {flight.date && <time dateTime={flight.date}>{formatPersianDate(flight.date)}</time>}
              {flight.number && <span>شماره پرواز <bdi>{flight.number}</bdi></span>}
            </div>
          </article>
        );
      })}
    </section>
    </div>
    </>
  );
}
function Fact({ label, value }: { label: string; value: string }) {
  return <div className="min-w-0"><dt className="text-muted">{label}</dt><dd className="break-words font-bold text-brand">{value}</dd></div>;
}
