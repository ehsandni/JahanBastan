"use client";

import {
  cloneElement,
  createContext,
  type MouseEventHandler,
  type ReactElement,
  type ReactNode,
  useContext,
} from "react";
import styles from "./mobile-inquiry-action.module.css";

const InquiryPhone = createContext("");

export function MobileInquiryProvider({ phone, children }: { phone: string; children: ReactNode }) {
  return <InquiryPhone.Provider value={phone}>{children}</InquiryPhone.Provider>;
}

export function inquiryPhoneNumber(phone: string) {
  return phone
    .replace(/[۰-۹]/g, digit => String("۰۱۲۳۴۵۶۷۸۹".indexOf(digit)))
    .replace(/[٠-٩]/g, digit => String("٠١٢٣٤٥٦٧٨٩".indexOf(digit)))
    .replace(/[^\d+]/g, "");
}

/** Also intercept implicit form submissions, so Enter cannot start a mobile purchase. */
export function useMobileInquiryRedirect() {
  const phone = useContext(InquiryPhone);
  return () => {
    if (!window.matchMedia("(max-width: 639px)").matches) return false;
    const number = inquiryPhoneNumber(phone);
    if (number) window.location.assign(`tel:${number}`);
    return true;
  };
}

/** A mobile call action; the original checkout control remains on desktop. */
export function MobileInquiryAction({ label, children, description }: {
  label: string;
  children: ReactElement<{ className?: string; onClick?: MouseEventHandler<HTMLElement> }>;
  description?: string;
}) {
  const phone = useContext(InquiryPhone);
  const number = inquiryPhoneNumber(phone);
  const redirect = useMobileInquiryRedirect();
  return (
    <>
      <a
        className={`${children.props.className ?? ""} ${styles.inquiry}`}
        href={number ? `tel:${number}` : undefined}
        aria-disabled={!number || undefined}
      >
        <span>{label}</span>
        {description && <small>{description}</small>}
        <b dir="ltr">{phone || "شماره تماس در دسترس نیست"}</b>
      </a>
      {cloneElement(children, {
        className: `${children.props.className ?? ""} ${styles.desktop}`,
        onClick: event => {
          if (window.matchMedia("(max-width: 639px)").matches) {
            event.preventDefault();
            redirect();
          } else children.props.onClick?.(event);
        },
      })}
    </>
  );
}
