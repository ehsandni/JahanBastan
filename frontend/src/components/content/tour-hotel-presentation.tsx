import { hasDetail } from "@/lib/has-detail";
import type { ReactNode } from "react";
import Link from "next/link";
import Image from "next/image";
import { HotelStars } from "./hotel-stars";
import { TourHotelGallery } from "./tour-hotel-gallery";
import styles from "./tour-hotel-presentation.module.css";

type Props = {
  name: string;
  href?: string;
  images: string[];
  locationHref: string;
  locationLabel?: string;
  roomType?: string;
  serviceType?: string;
  stars?: number;
  badges: ReactNode;
  amenities: ReactNode;
  rates?: ReactNode;
};

export function TourHotelPresentation({ name, href, images, locationHref, locationLabel, roomType, serviceType, stars, badges, amenities, rates }: Props) {
  const mealService = serviceType?.replace(/^\s*[0-5۰-۵]\s*[*★☆]?\s*\/\s*/, "").trim();
  return (
    <div className={styles.presentation} data-standalone-hotel>
      <div className={styles.media}>
        <div className={styles.desktopGallery}><TourHotelGallery name={name} gallery={images} /></div>
        <div className={`${styles.mobileCover} ${styles.galleryStage} ${!images[0] ? styles.galleryFallback : ""}`}>
          {images[0] ? <Image alt={name} src={images[0]} fill sizes="(max-width: 639px) 100vw, 260px" unoptimized /> : "بدون تصویر"}
        </div>
      </div>
      <div className={styles.hotelInfo}>
        <div className={styles.hotelHeading}>
          <h3>{href ? <Link href={href}>{name}</Link> : name}</h3>
          {Number(stars) > 0 && <span className={styles.rating}>
            <HotelStars rating={stars ?? 0} size="sm" />
          </span>}
        </div>
        <div className={styles.locationRow}>
          <a className={styles.location} href={locationHref} target="_blank" rel="noreferrer"><span className={styles.desktopLocation}>لوکیشن</span><span className={styles.mobileLocation}><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7"><path d="M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="3"/></svg>{locationLabel || "موقعیت هتل"}</span></a>
          {href && <Link className={styles.mobileDetails} href={href} aria-label={`جزئیات هتل ${name}`}><span>جزئیات هتل</span><svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="m14 7-5 5 5 5" /></svg></Link>}
        </div>
        {(hasDetail(roomType) || hasDetail(mealService)) && <dl className={styles.mobileRoomMeta}>
          {hasDetail(roomType) && <div><dt>نوع اتاق</dt><dd><bdi>{roomType}</bdi></dd></div>}
          {hasDetail(mealService) && <div><dt className={styles.mealLabel}><svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M6 3v8M3.5 3v5a2.5 2.5 0 0 0 5 0V3M6 11v10M14 3v18M14 3c4 1 5 4 5 7h-5" /></svg>خدمات</dt><dd><bdi>{mealService}</bdi></dd></div>}
        </dl>}
        {badges && <div className={styles.badges}>{badges}</div>}
        {amenities && <div className={styles.amenities}>{amenities}</div>}

      </div>
      {rates && <div className={styles.prices}>{rates}</div>}
    </div>
  );
}
