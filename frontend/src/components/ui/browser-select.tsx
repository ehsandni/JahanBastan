"use client";

import { useEffect, useId, useMemo, useRef, useState, useSyncExternalStore, type KeyboardEvent, type SelectHTMLAttributes } from "react";
import { createPortal } from "react-dom";
import { ChevronDownIcon, CloseIcon, SearchIcon } from "@/components/layout/site-icons";
import { nextSelectIndex, normalizeSelectText, selectChoices, selectFieldLabel, selectOptionDescription, selectPresentation } from "@/lib/select-options";
import styles from "./browser-select.module.css";

const phoneQuery = "(max-width: 639px)";
function subscribe(notify: () => void) {
  const media = window.matchMedia(phoneQuery);
  media.addEventListener("change", notify);
  return () => media.removeEventListener("change", notify);
}
const phoneSnapshot = () => window.matchMedia(phoneQuery).matches;
const validationOwners = new WeakMap<HTMLFormElement, HTMLSelectElement>();

/** Preserve native form semantics; replace only the mobile browser picker. */
type BrowserSelectProps = SelectHTMLAttributes<HTMLSelectElement> & { searchable?: boolean; searchPlaceholder?: string };

export function BrowserSelect({ children, className = "", id: suppliedId, value, defaultValue, onChange, onInvalid, searchable: forceSearch, searchPlaceholder, ...props }: BrowserSelectProps) {
  const generatedId = useId();
  const id = suppliedId || `select-${generatedId}`;
  const phone = useSyncExternalStore(subscribe, phoneSnapshot, () => false);
  const custom = phone && !props.multiple && !(props.size && props.size > 1);
  const nativeRef = useRef<HTMLSelectElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const optionRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const options = useMemo(() => selectChoices(children), [children]);
  const firstValue = options.find(option => !option.disabled)?.value ?? "";
  const [uncontrolled, setUncontrolled] = useState(String(defaultValue ?? firstValue));
  const selectedValue = value !== undefined ? String(value) : options.some(option => option.value === uncontrolled) ? uncontrolled : firstValue;
  const selected = options.find(option => option.value === selectedValue);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const [invalid, setInvalid] = useState(false);
  const fallbackLabel = props["aria-label"] || props.title || selectFieldLabel(props.name);
  const ariaLabel = props["aria-label"];
  const [label, setLabel] = useState(fallbackLabel);
  const [context, setContext] = useState("");
  const presentation = selectPresentation(label, props.name, options, forceSearch);
  const searchable = presentation.searchable;
  const visible = useMemo(() => options.filter(option => normalizeSelectText(`${option.label} ${option.group || ""} ${option.searchText || ""}`).includes(normalizeSelectText(query))), [options, query]);
  const emptyOption = options.find(option => option.value === "" && !option.disabled);
  const resetOption = presentation.kind === "sort" ? options.find(option => option.value === "recommended") : emptyOption;
  const canReset = resetOption !== undefined && resetOption.value !== selectedValue && !props.disabled;
  const accessibleLabel = context && /^(خواندن|نوشتن|مکالمه|روز|ماه|سال|هتل)$/.test(label) ? `${context}، ${label}` : label;

  useEffect(() => {
    let alive = true;
    if (value === undefined) queueMicrotask(() => {
      if (alive && nativeRef.current) setUncontrolled(nativeRef.current.value);
    });
    return () => { alive = false; };
  }, [options, value, custom]);

  useEffect(() => {
    const select = nativeRef.current, form = select?.form;
    if (!custom) queueMicrotask(() => setOpen(false));
    return () => { if (form && validationOwners.get(form) === select) validationOwners.delete(form); };
  }, [custom]);

  useEffect(() => {
    let alive = true;
    queueMicrotask(() => {
      if (!alive || !nativeRef.current) return;
      // Exclude option text and the control itself from surrounding label text.
      const labels = [...Array.from(document.querySelectorAll<HTMLLabelElement>("label")).filter(item => item.htmlFor === id), nativeRef.current.closest("label")];
      const text = labels.flatMap(item => {
        if (!item) return [];
        const clone = item.cloneNode(true) as HTMLElement;
        clone.querySelectorAll("[data-browser-select], select").forEach(control => control.remove());
        return [clone.textContent?.replace(/\s+/g, " ").trim() || ""];
      }).filter(Boolean).join(" ");
      setLabel(ariaLabel || text || fallbackLabel);
      setContext(nativeRef.current.closest("fieldset")?.querySelector(":scope > legend")?.textContent?.trim() || "");
    });
    return () => { alive = false; };
  }, [children, fallbackLabel, id, ariaLabel]);

  useEffect(() => {
    const form = nativeRef.current?.form;
    if (!form) return;
    let task: ReturnType<typeof setTimeout> | undefined;
    // Reset's native default action can run after a microtask checkpoint.
    // Read the reset value on the next task, after the browser has applied it.
    const reset = (event: Event) => {
      clearTimeout(task);
      task = setTimeout(() => {
        if (event.defaultPrevented) return;
        const select = nativeRef.current;
        if (select) {
          if (value !== undefined) select.value = String(value);
          setUncontrolled(select.value);
        }
        setInvalid(false); setOpen(false); setQuery("");
      }, 0);
    };
    form.addEventListener("reset", reset);
    return () => { clearTimeout(task); form.removeEventListener("reset", reset); };
  }, [value]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && custom) {
      const position = () => {
        const viewport = window.visualViewport;
        const top = viewport?.offsetTop ?? 0, height = viewport?.height ?? window.innerHeight;
        dialog.style.setProperty("--select-viewport-height", `${height}px`);
        dialog.style.setProperty("--select-viewport-top", `${top}px`);
        if (presentation.surface !== "popover" || !triggerRef.current) return;
        const rect = triggerRef.current.getBoundingClientRect();
        const width = Math.min(Math.max(rect.width, presentation.kind === "numeric" || presentation.kind === "month" ? 300 : 240), window.innerWidth - 16);
        const left = Math.max(8, Math.min(rect.right - width, window.innerWidth - width - 8));
        const below = top + height - rect.bottom - 16, above = rect.top - top - 16;
        const down = below >= Math.min(dialog.scrollHeight || 320, 320) || below >= above;
        dialog.style.setProperty("--select-left", `${left}px`);
        dialog.style.setProperty("--select-width", `${width}px`);
        dialog.style.setProperty("--select-height", `${Math.max(120, Math.min(440, down ? below : above))}px`);
        dialog.style.setProperty("--select-top", `${down ? rect.bottom + 6 : Math.max(top + 8, rect.top - Math.min(dialog.scrollHeight, above) - 6)}px`);
      };
      if (!dialog.open) {
        if (presentation.surface === "popover" && !nativeRef.current?.closest("dialog[open]")) dialog.show();
        else dialog.showModal();
        position();
        if (searchable) searchRef.current?.focus();
        else optionRefs.current[active]?.focus({ preventScroll: true });
      }
      position();
      const oldOverflow = document.body.style.overflow;
      if (presentation.surface !== "popover") document.body.style.overflow = "hidden";
      const outside = (event: PointerEvent) => { if (!dialog.contains(event.target as Node) && !triggerRef.current?.contains(event.target as Node)) close(); };
      document.addEventListener("pointerdown", outside);
      window.addEventListener("resize", position);
      window.addEventListener("scroll", position, true);
      window.visualViewport?.addEventListener("resize", position);
      return () => { if (presentation.surface !== "popover") document.body.style.overflow = oldOverflow; document.removeEventListener("pointerdown", outside); window.removeEventListener("resize", position); window.removeEventListener("scroll", position, true); window.visualViewport?.removeEventListener("resize", position); };
    } else if (dialog.open) dialog.close();
  }, [open, custom, searchable, active, presentation.surface, presentation.kind]);

  function close() {
    const select = nativeRef.current, form = select?.form;
    if (form && validationOwners.get(form) === select) validationOwners.delete(form);
    setOpen(false);
    triggerRef.current?.focus();
  }
  function show(key?: string) {
    const current = options.findIndex(option => option.value === selectedValue && !option.disabled);
    setQuery("");
    setActive(key === "Home" || key === "End" ? nextSelectIndex(options, current, key) : current >= 0 ? current : nextSelectIndex(options, -1, "Home"));
    setOpen(true);
  }
  function applyOption(option: (typeof options)[number] | undefined) {
    const select = nativeRef.current;
    if (!option || option.disabled || !select || select.matches(":disabled")) return;
    // Keep the actual select as the only named field and emit its real change
    // event, so existing handlers still receive an HTMLSelectElement and form.
    if (select.value !== option.value) {
      select.value = option.value;
      select.dispatchEvent(new Event("change", { bubbles: true }));
    }
    setInvalid(false); close();
  }
  function choose(index: number) { applyOption(visible[index]); }
  function move(event: KeyboardEvent<HTMLDialogElement>) {
    if (event.key === "Escape") { event.preventDefault(); close(); return; }
    if (event.key === "Enter" && event.target === searchRef.current) {
      event.preventDefault(); choose(active); return;
    }
    if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) return;
    if (event.target === searchRef.current && ["Home", "End"].includes(event.key)) return;
    event.preventDefault();
    const next = nextSelectIndex(visible, event.target === searchRef.current ? -1 : active, event.key);
    setActive(next);
    optionRefs.current[next]?.focus();
  }

  const native = <select {...props} id={custom ? `${id}-native` : suppliedId} ref={element => {
    nativeRef.current = element;
    if (element && value === undefined) element.value = selectedValue;
  }}
    value={value} defaultValue={defaultValue} className={`${className} ${custom ? styles.native : ""}`}
    aria-hidden={custom || props["aria-hidden"]} tabIndex={custom ? -1 : props.tabIndex}
    onChange={event => { setUncontrolled(event.currentTarget.value); setInvalid(false); onChange?.(event); }}
    onInvalid={event => {
      onInvalid?.(event);
      if (custom && !event.defaultPrevented) {
        event.preventDefault(); setInvalid(true);
        const select = event.currentTarget, form = select.form;
        if (!form || !validationOwners.has(form)) {
          if (form) validationOwners.set(form, select);
          show();
        }
      }
    }}>{children}</select>;
  if (!custom) return native;

  return <div data-browser-select data-select-kind={presentation.kind} className={styles.root}>
    {native}
    <button id={id} type="button" className={`${className} ${styles.trigger}`} ref={triggerRef} disabled={props.disabled || (!presentation.count && !canReset)}
      role="combobox" aria-haspopup="dialog" aria-controls={`${id}-popup`} aria-expanded={open} aria-label={accessibleLabel}
      aria-invalid={invalid || props["aria-invalid"]} aria-required={props.required}
      aria-describedby={invalid ? `${id}-error` : props["aria-describedby"]}
      onClick={event => { event.preventDefault(); show(); }}
      onKeyDown={event => { if (["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) { event.preventDefault(); show(event.key); } }}>
      <span data-select-empty={!selectedValue || undefined}>{selected?.label || (presentation.count ? "انتخاب کنید" : "گزینه‌ای برای انتخاب نیست")}</span><ChevronDownIcon aria-hidden="true" className="size-4" />
    </button>
    {invalid && <p id={`${id}-error`} className={styles.error} role="alert">{label} را انتخاب کنید.</p>}
    {createPortal(<dialog id={`${id}-popup`} ref={dialogRef} className={styles.popup} data-kind={presentation.kind} data-surface={presentation.surface} data-long={searchable || undefined} dir={props.dir || "rtl"}
      aria-labelledby={`${id}-title`} onCancel={event => { event.preventDefault(); close(); }} onClose={close}
      onClick={event => { const rect = event.currentTarget.getBoundingClientRect(); if (event.target === event.currentTarget && (event.clientY < rect.top || event.clientY > rect.bottom || event.clientX < rect.left || event.clientX > rect.right)) close(); }} onKeyDown={move}>
      <header className={styles.header}><div><h2 id={`${id}-title`}>{label}</h2>{presentation.surface !== "popover" && presentation.kind !== "sort" && <p>{context && context !== label ? `${context} · ` : ""}{presentation.count.toLocaleString("fa-IR")} گزینه</p>}</div><button type="button" aria-label="بستن فهرست" onClick={close}><CloseIcon className="size-5" aria-hidden="true" /></button></header>
      {canReset && <div className={styles.actions}><button type="button" onClick={() => applyOption(resetOption)}>{presentation.kind === "sort" ? "بازنشانی ترتیب" : "پاک کردن انتخاب"}</button></div>}
      {searchable && <div className={styles.search}><SearchIcon aria-hidden="true" className="size-4" /><input type="search" ref={searchRef} value={query} aria-label={`جست‌وجو در ${accessibleLabel}`} placeholder={searchPlaceholder || `جست‌وجوی ${label}`} inputMode={presentation.kind === "numeric" ? "numeric" : undefined}
        onChange={event => { setQuery(event.target.value); setActive(nextSelectIndex(options.filter(option => normalizeSelectText(`${option.label} ${option.group || ""} ${option.searchText || ""}`).includes(normalizeSelectText(event.target.value))), -1, "Home")); }} />{query && <button className={styles.clearSearch} type="button" aria-label="پاک کردن جست‌وجو" onClick={() => { setQuery(""); setActive(nextSelectIndex(options, -1, "Home")); searchRef.current?.focus(); }}><CloseIcon className="size-4" aria-hidden="true" /></button>}</div>}
      {query && <p className={styles.resultCount} role="status">{visible.filter(option => option.value !== "").length.toLocaleString("fa-IR")} گزینه برای «{query}»</p>}
      <ul className={styles.options} data-kind={presentation.kind} role="listbox" aria-label={accessibleLabel}>
        {visible.map((option, index) => <li key={`${option.value}-${index}`} data-empty={!option.value || undefined} role="presentation">
          {option.group && option.group !== visible[index - 1]?.group && <p className={styles.group}>{option.group}</p>}
          <button type="button" role="option" disabled={option.disabled} aria-selected={option.value === selectedValue} aria-label={presentation.kind === "catalog" || presentation.kind === "currency" ? option.label : undefined}
            tabIndex={index === active ? 0 : -1} ref={element => { optionRefs.current[index] = element; }}
            onFocus={() => setActive(index)} onClick={() => choose(index)}>
            <span className={styles.optionText}><span>{presentation.kind === "currency" ? option.label.replace(/\s*\([A-Z]{3}\)/g, "") : presentation.kind === "catalog" ? option.label.split(" · ")[0] : option.label}</span>
              {presentation.kind === "catalog" && option.label.includes(" · ") && <span className={styles.catalogDetails}>{option.label.split(" · ").slice(1).map((part, index) => <span key={index}><bdi>{part}</bdi></span>)}</span>}
              {selectOptionDescription(presentation.kind, option) && <small>{selectOptionDescription(presentation.kind, option)}</small>}
              {presentation.kind === "rating" && option.value && <span className={styles.stars} aria-hidden="true">{Array.from({ length: Number(option.value) }, (_, star) => <svg width="18" height="18" key={star} viewBox="0 0 24 24" fill="currentColor"><path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2-5.6-3-5.6 3 1.1-6.2L3 9.6l6.2-.9Z" /></svg>)}</span>}
            </span>{presentation.kind === "currency" && option.value && <span className={styles.code} dir="ltr">{option.value}</span>}{option.value === selectedValue && <svg aria-hidden="true" className="size-5" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="m5 12 4 4L19 6" /></svg>}
          </button>
        </li>)}
        {!visible.length && <li className={styles.empty} role="presentation"><p role="status">{query ? "گزینه‌ای با این عبارت پیدا نشد." : "گزینه‌ای برای انتخاب وجود ندارد."}</p></li>}
      </ul>
    </dialog>, document.body)}
  </div>;
}
