import { cache } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { HotelAmenities } from "@/components/content/hotel-amenities";
import { CountryFlag } from "@/components/content/country-flag";
import { HotelImageGallery } from "@/components/content/hotel-image-gallery";
import { HotelLocationMap } from "@/components/content/hotel-location-map";
import { HotelStars } from "@/components/content/hotel-stars";
import { HotelShareButton } from "@/components/content/hotel-detail-actions";
import { HotelSectionNavigation } from "@/components/content/hotel-section-navigation";
import { LocationIcon } from "@/components/layout/site-icons";
import styles from "@/components/content/hotel-detail-mobile.module.css";
import { RichText } from "@/components/content/rich-text";
import { PageIntro } from "@/components/layout/page-intro";
import { Container } from "@/components/ui/container";
import { apiGet } from "@/lib/api/client";
import { findCountryImageId } from "@/lib/country-name";
import { getPublicSettings } from "@/lib/api/public-settings";
import { toPersianDigits } from "@/lib/persian-number";

type Props = {
  params: Promise<{ slug: string }>;
};
type Hotel = {
  avinaProfile?: Record<string, string> | null;
  name: string;
  slug: string;
  starRating: number;
  summary: string;
  description: string;
  locationDescription: string | null;
  roomsDescription: string | null;
  amenitiesDescription: string | null;
  diningDescription: string | null;
  bookingDescription: string | null;
  pricingDescription: string | null;
  policiesDescription: string | null;
  cancellationPolicy: string | null;
  basePrice: string | null;
  currency: string;
  region: string | null;
  address: string | null;
  imageId: number | null;
  imageAltText: string | null;
  galleryImageIds: number[];
  roomTypes: { id: number; name: string; priceAmount: string; currency: string }[];
  destination: { title: string; slug: string; country: string };
};
type Country = { name: string; imageId: number | null };

// Page and metadata share the same fresh read for this server render only.
const readHotel = cache((slug: string) => apiGet<Hotel>(`/hotels/${slug}`, { cache: "no-store" }));

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const hotel = await readHotel(slug).catch(() => null);
  return {
    title: hotel?.name ?? "هتل",
    description: hotel?.summary,
    alternates: { canonical: `/hotels/${slug}/` },
  };
}

export default async function HotelDetailPage({ params }: Props) {
  const { slug } = await params;
  const [hotel, countryPayload, settings] = await Promise.all([
    readHotel(slug).catch(() => null),
    apiGet<{ items: Country[] }>("/countries", { cache: "no-store" }).catch(() => ({ items: [] })),
    getPublicSettings().catch(() => null),
  ]);
  if (!hotel) notFound();
  const countryFlagImageId = findCountryImageId(countryPayload.items, hotel.destination.country);
  const phone = settings?.phone?.trim() ?? "";
  const phoneDigits = phone.replace(/[۰-۹]/g, digit => String("۰۱۲۳۴۵۶۷۸۹".indexOf(digit))).replace(/[٠-٩]/g, digit => String("٠١٢٣٤٥٦٧٨٩".indexOf(digit))).replace(/[^\d+]/g, "");

  const images = [hotel.imageId, ...hotel.galleryImageIds].filter(
    (id, index, values): id is number =>
      Boolean(id) && values.indexOf(id) === index,
  ).slice(0, 7);
  const sections = [
    ["معرفی هتل", hotel.description],
    ["موقعیت و دسترسی", hotel.locationDescription],
    ["اتاق‌ها و سوئیت‌ها", hotel.roomsDescription],
    ["رستوران‌ها و پذیرایی", hotel.diningDescription],
    ["رزرو و اقامت", hotel.bookingDescription],
    ["قوانین عمومی هتل", hotel.policiesDescription],
    ["قوانین لغو و استرداد هتل", hotel.cancellationPolicy],
  ] as const;
  const amenities = [...new Set((hotel.amenitiesDescription ?? "")
    .replace(/<(?:br|\/li|\/p|\/div)\b[^>]*>/gi, "\n").replace(/<[^>]*>/g, "")
    .split(/[|\n]+/).map(value => value.trim()).filter(Boolean))];

  return (
    <>
      <PageIntro compact
        className={styles.desktopIntro}
        eyebrow={<span className="inline-flex items-center gap-2"><CountryFlag country={hotel.destination.country} imageId={countryFlagImageId} />{hotel.destination.country}<HotelStars rating={hotel.starRating} /></span>}
        title={hotel.name}
        description={hotel.summary}
      />
      <Container className={`${styles.content} !max-w-[1320px] py-4 sm:py-6`}>
        {images.length ? (
          <div className={styles.gallery}><HotelImageGallery mobileDetail hotelName={hotel.name} imageAltText={hotel.imageAltText} imageIds={images} /></div>
        ) : null}
        <header className={styles.identity}>
          <div className={styles.name}><HotelStars rating={hotel.starRating} /><h1 dir="auto">{hotel.name}</h1></div>
          <HotelShareButton name={hotel.name} />
          <a className={styles.locationLink} href="#hotel-location"><LocationIcon width={18} height={18} aria-hidden="true" />{[hotel.destination.title, hotel.region].filter(Boolean).join("، ")}</a>
        </header>
        <HotelSectionNavigation />
        <div className={`${styles.details} mt-4 grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,18rem)]`}>
          <article id="hotel-about" className={`${styles.about} space-y-6`}>
            {!hotel.description?.trim() ? <section className={styles.mobileFallback}><h2>درباره هتل</h2><p>{hotel.summary || "برای دریافت اطلاعات تکمیلی این هتل، با کارشناسان جهان باستان تماس بگیرید."}</p></section> : null}
            {sections.map(([title, content], index) => content ? <HotelSection content={content} key={title} title={title} mobileTitle={index === 0 ? "درباره هتل" : undefined} /> : null)}
          </article>
          <aside id="hotel-reservation" className={`${styles.reservation} h-fit min-w-0 self-start rounded-2xl border border-border bg-surface-muted p-4 lg:sticky lg:top-5`}>
            <h2 className="font-black text-brand"><span className={styles.desktopLabel}>اطلاعات اقامت</span><span className={styles.mobileLabel}>استعلام قیمت و رزرو هتل</span></h2>
            <p className={styles.reservationHotel} dir="auto">{hotel.name}</p>
            <p className={styles.reservationCopy}>برای بررسی ظرفیت و قیمت اتاق، تاریخ ورود و خروج و تعداد مسافران را به کارشناسان رزرو اعلام کنید.</p>
            <div className={styles.reservationChecklist}><p>هنگام تماس، این اطلاعات را آماده داشته باشید:</p><ul><li>تاریخ ورود و خروج</li><li>تعداد مسافران و اتاق‌ها</li></ul></div>
            <dl className="mt-4 space-y-3 text-sm">
              {Object.entries({ englishName: "نام انگلیسی", chainName: "زنجیره هتل", checkInTime: "ساعت ورود", checkOutTime: "ساعت خروج", website: "وب‌سایت هتل" }).map(([key, label]) =>
                hotel.avinaProfile?.[key] ? <div key={key}><dt className="text-muted">{label}</dt><dd className="font-bold">{hotel.avinaProfile[key]}</dd></div> : null)}
              <div>
                <dt className="text-muted">کشور و مقصد</dt>
                <dd className="inline-flex items-center gap-2 font-bold"><CountryFlag country={hotel.destination.country} imageId={countryFlagImageId} />{hotel.destination.country}، {hotel.destination.title}</dd>
              </div>
              {hotel.region ? <div><dt className="text-muted">منطقه</dt><dd className="font-bold">{hotel.region}</dd></div> : null}
              {hotel.address ? <div><dt className="text-muted">نشانی</dt><dd className="font-bold">{hotel.address}</dd></div> : null}
            </dl>
            <Link className={`${phoneDigits ? styles.desktopContact : ""} mt-6 block rounded-xl bg-accent px-4 py-3 text-center font-black text-brand`} href="/contact/">
              درخواست اطلاعات و رزرو
            </Link>
            {phoneDigits ? <a className={styles.callButton} href={`tel:${phoneDigits}`}><span>تماس برای استعلام رزرو</span><b dir="ltr">{toPersianDigits(phone)}</b></a> : null}
          </aside>
        </div>
        {hotel.amenitiesDescription?.trim() ? (
          <div className={`${styles.desktopAmenities} mt-5`}>
            <HotelAmenities description={hotel.amenitiesDescription} region={null} roomType="" serviceType="" variant="detail" />
          </div>
        ) : null}
        <section id="hotel-facilities" className={styles.facilities}>
          <h2>امکانات هتل</h2>
          {amenities.length ? <ul>{amenities.map(label => <li key={label}><svg aria-hidden="true" width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d="m5 12 4 4L19 6" /></svg><span>{label}</span></li>)}</ul> : <p className={styles.emptyAmenities}>برای اطلاع از امکانات و خدمات این هتل، با کارشناسان جهان باستان تماس بگیرید.</p>}
        </section>
        <div id="hotel-location" className={`${styles.map} mt-8`}>
          <HotelLocationMap
            mobileDetail
            address={hotel.address}
            country={hotel.destination.country}
            destination={hotel.destination.title}
            name={hotel.name}
            region={hotel.region}
          />
        </div>
      </Container>
    </>
  );
}

function HotelSection({ title, content, mobileTitle }: { title: string; content: string; mobileTitle?: string }) {
  return (
    <section className="rounded-3xl border border-border bg-surface p-5 shadow-sm sm:p-7">
      <h2 className="mb-4 text-xl font-black text-brand sm:text-2xl">{mobileTitle ? <><span className={styles.desktopLabel}>{title}</span><span className={styles.mobileLabel}>{mobileTitle}</span></> : title}</h2>
      <RichText content={content} />
    </section>
  );
}
