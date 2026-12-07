"use client";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
export function HomeServiceBar({ children }: { children: ReactNode }) {
  const anchor = useRef<HTMLDivElement>(null);
  const [fixed, setFixed] = useState(false);
  const [height, setHeight] = useState(0);
  useEffect(() => {
    const element = anchor.current;
    if (!element || !element.closest("[data-homepage-hero]")) return;
    const update = () => {
      const rect = element.getBoundingClientRect();
      if (!fixed) setHeight(rect.height);
      setFixed(window.matchMedia("(max-width: 639px)").matches && rect.top < 0);
    };
    update();
    window.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    return () => { window.removeEventListener("scroll", update); window.removeEventListener("resize", update); };
  }, [fixed]);
  return <div ref={anchor} style={fixed ? { height } : undefined}>{fixed ? createPortal(<div className="home-fixed-service-bar">{children}</div>, document.body) : children}</div>;
}
