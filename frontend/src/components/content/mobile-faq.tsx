"use client";

import { type ReactNode, useId, useState } from "react";
import { RichText } from "./rich-text";
import styles from "./mobile-faq.module.css";

type Item = { id: string | number; question: string; answer: string };

export function MobileFaq({ items, title = "سوالات متداول" }: { items: ReadonlyArray<Item>; title?: string }) {
  const [openId, setOpenId] = useState<Item["id"] | null>(null);
  const prefix = useId();
  if (!items.length) return null;
  return <section className={styles.mobile} data-mobile-faq aria-labelledby={`${prefix}-title`}>
    <h2 id={`${prefix}-title`} className={styles.title}>{title}</h2>
    <div className={styles.list}>{items.map((item, index) => {
      const open = openId === item.id;
      const questionId = `${prefix}-question-${index}`;
      const answerId = `${prefix}-answer-${index}`;
      return <div key={item.id} className={styles.item} data-open={open}>
        <h3 className={styles.question}><button type="button" id={questionId} aria-expanded={open} aria-controls={answerId} onClick={() => setOpenId(open ? null : item.id)}>
          <span className={styles.icon} aria-hidden="true"><svg width="25" height="25" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="9"/><path d="M9.6 9a2.5 2.5 0 0 1 4.9.7c0 1.8-2.5 2-2.5 3.3"/><circle cx="12" cy="16.5" r=".8" fill="currentColor" stroke="none"/></svg></span>
          <span className={styles.text}>{item.question}</span>
          <svg className={styles.chevron} aria-hidden="true" width="16" height="16" viewBox="0 0 16 16" fill="none"><path d="m3 6 5 5 5-5" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round"/></svg>
        </button></h3>
        <div id={answerId} role="region" aria-labelledby={questionId} hidden={!open} className={styles.answer}><RichText content={item.answer}/></div>
      </div>;
    })}</div>
  </section>;
}

export function ResponsiveFaq({ items, children, title }: { items: ReadonlyArray<Item>; children: ReactNode; title?: string }) {
  return <><MobileFaq items={items} title={title}/><div className={styles.desktop}>{children}</div></>;
}
