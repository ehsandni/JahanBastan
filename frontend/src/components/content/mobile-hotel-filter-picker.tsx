"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { createPortal, flushSync } from "react-dom";
import { CloseIcon, SearchIcon } from "@/components/layout/site-icons";
import { normalizeHotelText } from "@/lib/hotel-country-filters";
import styles from "./mobile-hotel-filter-picker.module.css";

type Option = { value: string; label: string };
type Props = {
  label: string;
  allLabel: string;
  value: string | string[];
  options: Option[];
  icon: ReactNode;
  searchable?: boolean;
  multiple?: boolean;
  allowText?: boolean;
  onChange: (value: string | string[]) => void;
};

export function MobileHotelFilterPicker({ label, allLabel, value, options, icon, searchable = false, multiple = false, allowText = false, onChange }: Props) {
  const id = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [selection, setSelection] = useState<string[]>([]);
  const fullHeight = searchable || (multiple && options.length > 7);
  const chosen = Array.isArray(value) ? value : value ? [value] : [];
  const selectedLabel = multiple ? chosen.length > 1 ? `${chosen.length.toLocaleString("fa-IR")} مورد انتخاب‌شده` : chosen[0] : options.find(option => option.value === value)?.label ?? value;
  const needle = normalizeHotelText(query);
  const visible = options.filter(option => normalizeHotelText(option.label).includes(needle));

  useEffect(() => {
    if (!open || !dialog.current) return;
    const sheet = dialog.current;
    const oldOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const viewport = window.visualViewport;
    const media = window.matchMedia("(min-width: 640px)");
    const update = () => {
      if (media.matches) { sheet.close(); return; }
      sheet.style.setProperty("--picker-height", `${viewport?.height ?? window.innerHeight}px`);
      sheet.style.setProperty("--picker-bottom", `${Math.max(0, window.innerHeight - (viewport?.height ?? window.innerHeight) - (viewport?.offsetTop ?? 0))}px`);
    };
    update();
    media.addEventListener("change", update);
    viewport?.addEventListener("resize", update);
    viewport?.addEventListener("scroll", update);
    return () => {
      document.body.style.overflow = oldOverflow;
      media.removeEventListener("change", update);
      viewport?.removeEventListener("resize", update);
      viewport?.removeEventListener("scroll", update);
      if (sheet.open) sheet.close();
    };
  }, [open, allowText]);

  function choose(next: string | string[]) { onChange(next); dialog.current?.close(); }
  function close() { setOpen(false); trigger.current?.focus({ preventScroll: true }); }

  return <>
    <button ref={trigger} className={styles.trigger} type="button" aria-label={label} aria-haspopup="dialog" aria-expanded={open} aria-controls={open ? id : undefined} onClick={() => {
      if (open || window.matchMedia("(min-width: 640px)").matches) return;
      flushSync(() => {
        setQuery(allowText && typeof value === "string" ? value : "");
        setSelection(chosen); setOpen(true);
      });
      dialog.current?.showModal();
      // Keep focus inside the initiating gesture so iOS can open its keyboard.
      if (allowText) search.current?.focus({ preventScroll: true });
    }}>
      <span className={styles.icon}>{icon}</span>
      <span className={styles.triggerCopy}>{selectedLabel && <small>{label}</small>}<span>{selectedLabel || label}</span></span>
      <svg className={styles.arrow} viewBox="0 0 12 12" aria-hidden="true"><path fill="currentColor" d="m2 4 4 5 4-5Z" /></svg>
    </button>
    {open && createPortal(<dialog ref={dialog} id={id} dir="rtl" aria-labelledby={`${id}-title`} className={styles.sheet} data-full-height={fullHeight} onClose={close} onClick={event => {
      if (event.target !== event.currentTarget) return;
      const rect = event.currentTarget.getBoundingClientRect();
      if (event.clientY < rect.top || event.clientY > rect.bottom || event.clientX < rect.left || event.clientX > rect.right) event.currentTarget.close();
    }}>
      <header className={styles.header}><button type="button" aria-label="بستن فیلتر" autoFocus={!allowText} onClick={() => dialog.current?.close()}><CloseIcon /></button><h2 id={`${id}-title`}>{label}</h2><span /></header>
      <div className={styles.content}>
        {searchable && <div className={styles.search}><SearchIcon /><input ref={search} type="search" aria-label={`جست‌وجوی ${label}`} placeholder={`جست‌وجوی ${label}`} autoComplete="off" enterKeyHint="search" value={query} onChange={event => setQuery(event.target.value)} onKeyDown={event => {
          if (event.key !== "Enter" || event.nativeEvent.isComposing) return;
          event.preventDefault();
          const exact = visible.find(option => normalizeHotelText(option.label) === needle);
          if (!multiple && exact) choose(exact.value);
          else if (allowText && query.trim()) choose(query.trim());
          else if (!multiple && visible.length === 1) choose(visible[0].value);
        }} /></div>}
        {multiple ? <fieldset className={styles.options}><legend className={styles.srOnly}>انتخاب {label}</legend>{visible.map(option => <label className={styles.option} key={option.value}><input type="checkbox" checked={selection.includes(option.value)} onChange={event => setSelection(current => event.target.checked ? [...current, option.value] : current.filter(item => item !== option.value))} /><bdi>{option.label}</bdi></label>)}</fieldset> : <ul className={styles.options}>
          {(!needle || allowText && Boolean(value)) && <li><button className={styles.option} type="button" aria-current={!value || undefined} onClick={() => choose("")}><span>{allLabel}</span>{!value && <span aria-hidden="true">✓</span>}</button></li>}
          {visible.map(option => <li key={option.value}><button className={styles.option} type="button" aria-current={option.value === value || undefined} onClick={() => choose(option.value)}><bdi>{option.label}</bdi>{option.value === value && <span aria-hidden="true">✓</span>}</button></li>)}
        </ul>}
        {!visible.length && <p className={styles.empty} role="status">گزینه‌ای پیدا نشد.</p>}
        {allowText && needle && <button className={styles.option} type="button" onClick={() => choose(query.trim())}>جست‌وجوی نام‌های شامل «{query.trim()}»</button>}
        {multiple && <footer className={styles.actions}><button type="button" onClick={() => choose(selection)}>تأیید امکانات</button>{selection.length > 0 && <button type="button" onClick={() => setSelection([])}>حذف انتخاب‌ها</button>}</footer>}
      </div>
    </dialog>, document.body)}
  </>;
}
