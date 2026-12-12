"use client";

import Image from "next/image";
import { createPortal } from "react-dom";
import { type RefObject, useEffect, useRef } from "react";
import { PUBLIC_API_BASE_URL } from "@/lib/api/client";
import styles from "./hotel-mobile-viewer.module.css";

type Props = {
  hotelName: string;
  imageIds: number[];
  activeIndex: number;
  onSelect: (index: number) => void;
  onClose: () => void;
  viewerRef: RefObject<HTMLDivElement | null>;
  closeButtonRef: RefObject<HTMLButtonElement | null>;
};

export function HotelMobileViewer({ hotelName, imageIds, activeIndex, onSelect, onClose, viewerRef, closeButtonRef }: Props) {
  const thumbnails = useRef<HTMLDivElement>(null);
  const touch = useRef<{ x: number; y: number } | null>(null);
  const change = (step: number) => onSelect((activeIndex + step + imageIds.length) % imageIds.length);
  useEffect(() => {
    const rail = thumbnails.current;
    const selected = rail?.querySelector('[aria-pressed="true"]');
    if (!rail || !selected) return;
    const outer = rail.getBoundingClientRect();
    const inner = selected.getBoundingClientRect();
    if (inner.left < outer.left) rail.scrollBy({ left: inner.left - outer.left - 4 });
    else if (inner.right > outer.right) rail.scrollBy({ left: inner.right - outer.right + 4 });
  }, [activeIndex]);
  return createPortal(<div className={styles.modal} role="dialog" aria-modal="true" aria-label={`نمای بزرگ تصاویر ${hotelName}`} ref={viewerRef}>
    <header className={styles.header}>
      <button className={styles.close} aria-label="بستن گالری تصاویر" type="button" onClick={onClose} ref={closeButtonRef}>×</button>
      <div><p dir="auto">{hotelName}</p><p className={styles.counter} dir="rtl" aria-live="polite">{(activeIndex + 1).toLocaleString("fa-IR")} از {imageIds.length.toLocaleString("fa-IR")}</p></div>
    </header>
    <div className={styles.stage} onTouchStart={e => { touch.current = { x: e.changedTouches[0].clientX, y: e.changedTouches[0].clientY }; }} onTouchEnd={e => { const start = touch.current; touch.current = null; if (!start) return; const dx = e.changedTouches[0].clientX - start.x; const dy = e.changedTouches[0].clientY - start.y; if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy)) change(dx < 0 ? 1 : -1); }}>
      <Image key={imageIds[activeIndex]} src={`${PUBLIC_API_BASE_URL}/media/${imageIds[activeIndex]}`} alt={`${hotelName}، تصویر ${(activeIndex + 1).toLocaleString("fa-IR")}`} fill sizes="100vw" className={styles.image} priority />
    </div>
    <footer className={styles.footer}>
      {imageIds.length > 1 ? <button className={styles.previous} aria-label="تصویر قبلی" onClick={() => change(-1)} type="button"><Arrow /></button> : null}
      <div className={styles.thumbnails} aria-label="انتخاب تصویر هتل" ref={thumbnails} dir="rtl">{imageIds.map((id, index) => <button key={id} type="button" aria-label={`انتخاب تصویر ${(index + 1).toLocaleString("fa-IR")}`} aria-pressed={index === activeIndex} onClick={() => onSelect(index)}><Image src={`${PUBLIC_API_BASE_URL}/media/${id}`} fill sizes="56px" alt="" /></button>)}</div>
      {imageIds.length > 1 ? <button className={styles.next} aria-label="تصویر بعدی" onClick={() => change(1)} type="button"><Arrow /></button> : null}
    </footer>
  </div>, document.body);
}

function Arrow() { return <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="m10 5 7 7-7 7M17 12H3" /></svg>; }
