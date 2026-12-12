"use client";

import { useEffect, useRef, useState } from "react";
import { BedIcon, ChevronDownIcon } from "@/components/layout/site-icons";
import { Dialog } from "@/components/ui/dialog";
import type { TourSearchRoom } from "@/lib/tour-search-rooms";

const newRoom = () => ({ adults: 2, children: 0, infants: 0 });
const groups = [
  ["adults", "بزرگسال", 1],
  ["children", "کودک", 0],
  ["infants", "نوزاد", 0],
] as const;

export function MobileTourRooms({ onComplete, initialRooms }: { onComplete: () => void; initialRooms?: TourSearchRoom[] }) {
  const addedRoomHeading = useRef<HTMLLegendElement>(null);
  const previousRoomCount = useRef(initialRooms?.length || 1);
  const [rooms, setRooms] = useState(initialRooms?.length ? initialRooms : [newRoom()]);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (rooms.length > previousRoomCount.current && rooms.length >= 3) {
      addedRoomHeading.current?.scrollIntoView({ block: "nearest", behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });
    }
    previousRoomCount.current = rooms.length;
  }, [rooms.length]);
  const sum = (group: keyof ReturnType<typeof newRoom>) => rooms.reduce((total, room) => total + room[group], 0);
  const total = sum("adults") + sum("children") + sum("infants");
  return <div className="mobile-tour-rooms" data-guests-field>
    <input type="hidden" name="rooms" value={JSON.stringify(rooms)} />
    <input type="hidden" name="adultCount" value={sum("adults")} />
    <input type="hidden" name="childCount" value={sum("children")} />
    <input type="hidden" name="infantCount" value={sum("infants")} />
    <input type="hidden" name="passengerCount" value={total} />
    <span className="mobile-room-label">اتاق‌ها و مسافران</span>
    <button className="mobile-filter-trigger" type="button" aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen(true)}>
      <span><strong>{rooms.length.toLocaleString("fa-IR")} اتاق</strong> · {total.toLocaleString("fa-IR")} مسافر</span><span aria-hidden="true"><ChevronDownIcon width={20} height={20} /></span>
    </button>
    <Dialog open={open} className="passenger-sheet" description={`${rooms.length.toLocaleString("fa-IR")} اتاق، ${total.toLocaleString("fa-IR")} مسافر`} title="اتاق‌ها و مسافران" onClose={() => setOpen(false)}>
      {rooms.map((room, index) => <fieldset className="mobile-room" key={index}>
        <legend ref={index === rooms.length - 1 ? addedRoomHeading : undefined}><span className="room-heading"><BedIcon width={18} height={18} />اتاق {(["اول", "دوم", "سوم", "چهارم", "پنجم", "ششم", "هفتم", "هشتم", "نهم"])[index]}</span>{rooms.length > 1 && <button className="room-remove" type="button" aria-label={`حذف اتاق ${(index + 1).toLocaleString("fa-IR")}`} onClick={() => setRooms(current => current.filter((_, i) => i !== index))}>حذف اتاق</button>}</legend>
        {groups.map(([group, label, min]) => {
          const adjust = (delta: number) => setRooms(current => current.map((item, i) => i === index ? {...item, [group]: item[group] + delta} : item));
          return <div className="passenger-row" key={group}><span><strong>{label}</strong><small>{group === "adults" ? "۱۲ سال به بالا" : group === "children" ? "۲ تا ۱۱ سال" : "کمتر از ۲ سال"}</small></span><div className="passenger-stepper" dir="ltr">
            <button type="button" disabled={room[group] <= min} aria-label={'کم کردن ' + label} onClick={() => adjust(-1)}>−</button>
            <output>{room[group].toLocaleString("fa-IR")}</output>
            <button type="button" disabled={total >= 20} aria-label={'افزودن ' + label} onClick={() => adjust(1)}>+</button></div>
          </div>;
        })}

      </fieldset>)}
      <footer className="passenger-actions"><button className="mobile-filter-trigger" type="button" disabled={rooms.length >= 9 || total > 18} onClick={() => setRooms(current => [...current, newRoom()])}><span aria-hidden="true" className="room-add-plus">+</span><span>افزودن اتاق</span></button>
      <button className="mobile-filter-done" type="button" onClick={() => {setOpen(false); onComplete();}}>تأیید انتخاب‌ها</button></footer>
    </Dialog>
  </div>;
}
