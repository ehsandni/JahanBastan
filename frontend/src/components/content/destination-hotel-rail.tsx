import Image from "next/image";
import Link from "next/link";
import { HotelIcon } from "@/components/layout/site-icons";
import { HotelStars } from "./hotel-stars";
import styles from "./mobile-hotel-country.module.css";

type Hotel = { id: number; slug: string; name: string; starRating: number; imageUrl: string | null };

/** Use the country catalogue's card styles and native snap scrolling. */
export function DestinationHotelRail({ hotels, destination }: { hotels: Hotel[]; destination: string }) {
  return <div className={styles.track} role="region" tabIndex={0} aria-label={`کارت‌های هتل ${destination}`}>
    {hotels.map(hotel => <Link className={styles.card} key={hotel.id} href={`/hotels/${hotel.slug}/`} aria-label={`مشاهده هتل ${hotel.name}`}>
      {hotel.imageUrl ? <Image src={hotel.imageUrl} alt="" fill sizes="(max-width: 639px) 85vw, 280px" /> : <HotelIcon className={styles.placeholder} />}
      <div className={styles.copy}><HotelStars rating={hotel.starRating} /><h3 dir="auto">{hotel.name}</h3><span className={styles.view}>مشاهده هتل <span aria-hidden="true">←</span></span></div>
    </Link>)}
  </div>;
}
