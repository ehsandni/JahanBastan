"use client";

import { useEffect, useState, useSyncExternalStore, type ReactNode } from "react";
import { Dialog } from "@/components/ui/dialog";

const phoneQuery = "(max-width: 639px)";

function subscribeToPhoneSize(notify: () => void) {
  const media = window.matchMedia(phoneQuery);
  media.addEventListener("change", notify);
  return () => media.removeEventListener("change", notify);
}

export function ResponsiveFilterPanel({ title, children }: { title: string; children: ReactNode }) {
  const phone = useSyncExternalStore(subscribeToPhoneSize,
    () => window.matchMedia(phoneQuery).matches, () => false);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const media = window.matchMedia("(min-width: 801px)");
    const update = () => setOpen(media.matches);
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);

  if (phone) return <>
    <button type="button" className="mobile-filter-trigger" aria-haspopup="dialog" onClick={() => setSheetOpen(true)}>{title}</button>
    <Dialog open={sheetOpen} title={title} onClose={() => setSheetOpen(false)}>
      {children}
      <button type="button" className="mobile-filter-done" onClick={() => setSheetOpen(false)}>بازگشت به نتایج</button>
    </Dialog>
  </>;

  return <details open={open} onToggle={(event) => setOpen(event.currentTarget.open)}>
    <summary className="cursor-pointer text-base font-black text-brand">{title}</summary>
    {children}
  </details>;
}
