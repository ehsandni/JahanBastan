"use client";

import { useEffect, useState } from "react";
import { BookIcon, ClipboardIcon, HelpCircleIcon, PassportIcon } from "@/components/layout/site-icons";
import styles from "./visa-section-navigation.module.css";

export function VisaSectionNavigation({ documents, description }: { documents: boolean; description: boolean }) {
  const sections = [
    { id: "visa-overview", label: "اطلاعات ویزا", Icon: PassportIcon },
    ...(documents ? [{ id: "visa-documents", label: "مدارک لازم", Icon: ClipboardIcon }] : []),
    ...(description ? [{ id: "visa-description", label: "توضیحات", Icon: BookIcon }] : []),
    { id: "visa-support", label: "راهنمای درخواست", Icon: HelpCircleIcon },
  ];
  const [active, setActive] = useState("visa-overview");
  useEffect(() => {
    const ids = ["visa-overview", ...(documents ? ["visa-documents"] : []), ...(description ? ["visa-description"] : []), "visa-support"];
    const refresh = () => {
      const id = window.location.hash.slice(1);
      setActive(ids.includes(id) ? id : ids[0]);
    };
    refresh();
    window.addEventListener("hashchange", refresh);
    window.addEventListener("popstate", refresh);
    return () => {
      window.removeEventListener("hashchange", refresh);
      window.removeEventListener("popstate", refresh);
    };
  }, [documents, description]);
  return <nav className={styles.navigation} aria-label="بخش‌های اطلاعات ویزا">
    {sections.map(({ id, label, Icon }) => <a href={`#${id}`} key={id} onClick={() => setActive(id)} aria-current={active === id ? "location" : undefined}>
      <Icon aria-hidden="true" width={16} height={16} /><span>{label}</span>
    </a>)}
  </nav>;
}
