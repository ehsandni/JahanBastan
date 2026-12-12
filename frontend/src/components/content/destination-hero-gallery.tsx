"use client";

import Image from "next/image";
import { useRef, useState } from "react";
import styles from "./destination-hero-gallery.module.css";

export function DestinationHeroGallery({ title, imageIds }: { title: string; imageIds: number[] }) {
  const rail = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(0);
  const images = [...new Set(imageIds)];
  function select(index: number) {
    rail.current?.children[index]?.scrollIntoView({ behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth", block: "nearest", inline: "start" });
  }
  if (!images.length) return null;
  return <div className={styles.root} role="region" aria-label={`تصاویر ${title}`} aria-roledescription="گالری">
    <div className={styles.rail} ref={rail} onScroll={() => {
      const box = rail.current;
      if (!box) return;
      const left = box.getBoundingClientRect().left;
      let nearest = 0, distance = Infinity;
      Array.from(box.children).forEach((slide, index) => {
        const delta = Math.abs(slide.getBoundingClientRect().left - left);
        if (delta < distance) { nearest = index; distance = delta; }
      });
      setActive(nearest);
    }}>
      {images.map((id, index) => <div key={id} className={styles.slide} role="group" aria-label={`${index + 1} از ${images.length}`}>
        <Image src={`/backend-gateway/media/${id}`} alt={`${title}، تصویر ${(index + 1).toLocaleString("fa-IR")}`} fill sizes="100vw" priority={index === 0} className={styles.image} />
      </div>)}
    </div>
    {images.length > 1 && <div className={styles.thumbnails} aria-label="انتخاب تصویر">{images.map((id,index) => <button key={id} type="button" aria-label={`نمایش تصویر ${(index+1).toLocaleString("fa-IR")}`} aria-pressed={active === index} onClick={() => select(index)}><Image src={`/backend-gateway/media/${id}`} alt="" fill sizes="56px" /></button>)}</div>}
  </div>;
}
