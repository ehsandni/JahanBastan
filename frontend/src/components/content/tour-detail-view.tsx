import type { ComponentProps, ReactNode } from "react";
import type { StructuredTour } from "./structured-tour-content";
import mobileStyles from "@/components/content/tour-mobile-detail.module.css";
import { MobileFaq } from "@/components/content/mobile-faq";
import { TourMobileNavigation } from "@/components/content/tour-mobile-navigation";
import { BookIcon, CalendarIcon, CreditCardIcon, PlaneTakeoffIcon, UsersIcon } from "@/components/layout/site-icons";
import type { TourProfileFacts } from "@/components/content/tour-profile-facts";
import Image from "next/image";
import Link from "next/link";
import { RichText } from "@/components/content/rich-text";
import { CountryFlag } from "@/components/content/country-flag";
import { StructuredTourContent } from "@/components/content/structured-tour-content";
import tourStyles from "@/components/content/structured-tour-content.module.css";
import { TourActions } from "@/components/content/tour-actions";
import { TourDetailTabs, type TourSection } from "@/components/content/tour-detail-tabs";
import { Container } from "@/components/ui/container";

type TourDetailProps = {
  item: StructuredTour & {
    title: string;
    imageAltText?: string | null;
    description?: string | null;
    summary?: string | null;
    isInstallmentAvailable: boolean;
  };
  images: string[];
  facts: ComponentProps<typeof TourProfileFacts>["facts"];
  tourCountry?: string | null;
  countryFlagImageId?: number | null;
  included: string[];
  excluded: string[];
  mobileTravelDates: string;
  mobileDatePicker?: ReactNode;
  departureFilter?: ReactNode;
  packageDepartureId?: number;
  downloadHref?: string;
  flights?: ReactNode;
  hotels?: ReactNode;
  status?: string;
  faqs: ComponentProps<typeof MobileFaq>["items"];
};

/** Both catalogue adapters provide content. This component owns the responsive layout. */
export function TourDetailView({
  item, images, facts, tourCountry, countryFlagImageId, included, excluded,
  mobileTravelDates, mobileDatePicker, departureFilter, packageDepartureId, downloadHref,
  flights, hotels, status, faqs,
}: TourDetailProps) {
  const hasHotels = Boolean(hotels);
  const heroImage = images[1] ?? images[0];
  const hasDocuments = Boolean(
    item.requiredDocuments ||
      item.tourNotes ||
      item.refundPolicy ||
      item.installmentTerms ||
      item.travelLegs.length ||
      item.itineraryDays.length ||
      included.length ||
      excluded.length,
  );
  const tourSections: TourSection[] = [
    "overview",
    ...(flights ? (["dates"] as const) : []),
    ...(hasHotels ? (["hotels"] as const) : []),
    ...(hasDocuments ? (["documents"] as const) : []),
  ];

  return (
    <Container className={`relative z-10 pb-14 ${tourStyles.profileContent} ${mobileStyles.page}`} data-scroll-reveal-skip>
      {heroImage ? <div className={mobileStyles.heroImage}><Image alt={item.imageAltText?.trim() || item.title} src={heroImage} unoptimized={heroImage.startsWith("https://")} referrerPolicy="no-referrer" fill sizes="(max-width: 639px) 100vw, 1px" className="object-cover" priority /></div> : null}
      <header className={mobileStyles.heading}>
        <h1 className="text-xl font-black text-brand sm:text-2xl">{item.title}</h1>
        {tourCountry && <span className={mobileStyles.flag}><CountryFlag country={tourCountry} imageId={countryFlagImageId} /></span>}
        {status && <span role="status" className={mobileStyles.installment}>{status}</span>}
        {item.isInstallmentAvailable && <Link className={mobileStyles.installment} href="/installments/"><CreditCardIcon width={15} height={15} aria-hidden="true" />امکان پرداخت اقساطی</Link>}
      </header>

      <div className={`${tourStyles.sideLayout} ${mobileStyles.layout}`}>
      <TourMobileNavigation hotels={hasHotels} flights={Boolean(flights)} itinerary={Boolean(item.travelLegs.length || item.itineraryDays.length)} documents={hasDocuments} />
      <TourDetailTabs
        sections={tourSections}
        sidebar
        compact
        departure={departureFilter}
        key={packageDepartureId}
        initialDepartureId={packageDepartureId}
        downloadHref={downloadHref}
      />
      <div data-tour-overview-documents>
          <div className="tour-tab-panel space-y-4" data-tour-section="overview" id="tour-overview">
            <dl className="hidden overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm sm:grid sm:grid-cols-2 lg:grid-cols-4" aria-label="اطلاعات کلیدی تور">
              {facts.map(({ label, value, detail, icon }) => (
                <div key={label} className="grid content-center gap-2 px-4 py-5 even:border-s even:border-slate-200 lg:[&:not(:first-child)]:border-s lg:border-slate-200">
                  <dt className="flex items-center gap-2 text-xs text-muted">

                      <span aria-hidden="true" className="text-brand [&_svg]:size-5">
                        {label === "تاریخ حرکت" ? <CalendarIcon /> : label === "شرکت هواپیمایی" ? <PlaneTakeoffIcon /> : label === "وضعیت تور" ? <UsersIcon /> : icon}
                      </span>
                      {label}
                  </dt>
                  <dd className="text-sm font-bold text-brand">{value}{detail && <span className="block text-xs text-muted">{detail}</span>}</dd>

                </div>
              ))}
            </dl>
            <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
              <header className="flex items-center gap-3">
                <span aria-hidden="true" className="grid size-10 place-items-center rounded-xl bg-blue-50 text-brand"><BookIcon className="size-5" /></span>
                <h2 className="text-lg font-bold text-brand">معرفی تور</h2>
              </header>
              <RichText className="mt-4 text-sm text-slate-700 [&_ul]:!p-0 [&_ul]:list-none [&_li]:relative [&_li]:ps-7 [&_li]:leading-7 [&_li]:before:absolute [&_li]:before:start-0 [&_li]:before:text-teal-600 [&_li]:before:content-['✓']"
                content={(item.description || item.summary || "").replace(/(?:\s*\/{2,})?\s*✅\s*/gu, "\n- ")} />
              <div className="mt-5 border-t border-slate-100 pt-4 sm:[&>div]:!flex sm:[&>div]:flex-wrap sm:[&>div]:!max-w-none [&_button]:!shadow-none [&_button]:gap-2 [&_button]:!text-sm [&_button]:!rounded-xl [&_button]:!min-h-11 [&_button.col-span-2]:!bg-brand sm:[&_button.col-span-2]:-order-1 sm:[&_button.col-span-2]:!w-auto sm:[&_button.col-span-2]:px-6 sm:[&_button.col-span-2]:whitespace-nowrap [&_button:not(.col-span-2)]:!w-auto [&_button:not(.col-span-2)]:!border-slate-200 [&_svg]:!inline-block [&_svg]:!size-4">
                <TourActions key={packageDepartureId} initialDepartureId={packageDepartureId} showBookingAction={hasHotels} downloadHref={downloadHref} title={item.title} />
              </div>
            </article>
          </div>
      </div>
      {flights ? (
        <div className="tour-tab-panel" data-tour-section="dates">
          {!hasHotels && mobileDatePicker && <div className={mobileStyles.hotelHeading}>{mobileDatePicker}</div>}
          {flights}
        </div>
      ) : null}

      {hasHotels ? (
        <div className="tour-tab-panel" data-tour-section="hotels">
          <div className={mobileStyles.hotelHeading} id="tour-mobile-hotels"><h2>انتخاب هتل و اتاق</h2>{mobileTravelDates && <p><CalendarIcon width={16} height={16} aria-hidden="true" />تاریخ سفر: {mobileTravelDates}</p>}{mobileDatePicker}</div>
          {hotels}
        </div>
      ) : null}
      {images.length > 1 ? (
        <section aria-label="گالری تصاویر تور" className="tour-tab-grid tour-tab-panel mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-4" data-tour-section="overview">
          {images.slice(1, 7).map((id, index) => (
            <div className={`relative aspect-square overflow-hidden rounded-3xl ${index === 0 ? "sm:col-span-2 sm:row-span-2" : ""}`} key={id}>
              <Image
                alt={`${item.imageAltText?.trim() || item.title}، تصویر ${index + 2}`}
                className="object-cover transition duration-500 hover:scale-105"
                fill
                sizes="(max-width:640px) 100vw, 33vw"
                src={id}
                unoptimized={id.startsWith("https://")}
                referrerPolicy="no-referrer"
              />
            </div>
          ))}
        </section>
      ) : null}

      <div className="tour-tab-layout" data-tour-overview-documents>
        <div className="space-y-6">
          {hasDocuments ? (
            <div className={`tour-tab-panel ${tourStyles.compactDetails}`} data-tour-section="documents" id="tour-documents">
              <StructuredTourContent item={item} showDepartures={false} showHotelPackages={false} />
            </div>
          ) : null}
          {(included.length || excluded.length) ? (
            <div id="tour-services" className={`tour-tab-grid tour-tab-panel grid sm:grid-cols-2 ${tourStyles.serviceGrid} ${tourStyles.compactDetails}`} data-tour-section="documents">
              {included.length > 0 && <section className={tourStyles.serviceCard}>
                <header className={tourStyles.serviceHeader}>
                  <span aria-hidden="true" className={tourStyles.serviceIcon}>✓</span>
                  <div><p>همراه این پکیج</p><h2>خدمات داخل برنامه</h2></div>
                </header>
                <ul className={tourStyles.serviceList}>{included.map((service) => <li key={service}><span aria-hidden="true">✓</span><span>{service}</span></li>)}</ul>
              </section>}
              {excluded.length > 0 && <section className={`${tourStyles.serviceCard} ${tourStyles.serviceExcluded}`}>
                <header className={tourStyles.serviceHeader}>
                  <span aria-hidden="true" className={tourStyles.serviceIcon}>×</span>
                  <div><p>نیازمند هماهنگی جداگانه</p><h2>خدمات خارج از برنامه</h2></div>
                </header>
                <ul className={tourStyles.serviceList}>{excluded.map((service) => <li key={service}><span aria-hidden="true">—</span><span>{service}</span></li>)}</ul>
              </section>}
            </div>
          ) : null}
        </div>
      </div>
      <MobileFaq items={faqs}/>
      </div>
    </Container>
  );
}
