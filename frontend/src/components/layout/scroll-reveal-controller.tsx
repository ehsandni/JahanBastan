"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";

const revealSelector = ["[data-scroll-reveal]", "main > section", "main article"].join(",");

export function ScrollRevealController() {
  const pathname = usePathname();

  useEffect(() => {
    // The effect cleanup removes the previous route's classes.
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches ||
        window.matchMedia("(max-width: 47.99rem)").matches ||
        !("IntersectionObserver" in window)) return;

    const elements = Array.from(document.querySelectorAll<HTMLElement>(revealSelector))
      .filter((element) => !element.closest("[data-scroll-reveal-skip]") && !element.querySelector(revealSelector));
    if (!elements.length) return;

    const frameIds = new Map<HTMLElement, number>();
    const revealed = new Set<HTMLElement>();

    // Never hide server-rendered content that is already on screen.
    const viewport = window.innerHeight;
    const pending = elements.filter(element => element.getBoundingClientRect().top >= viewport);
    if (!pending.length) return;
    pending.forEach((element, index) => {
      element.classList.add("scroll-reveal-pending");
      element.style.setProperty("--scroll-reveal-delay", String((index % 4) * 70) + "ms");
    });

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          const element = entry.target as HTMLElement;
          if (!entry.isIntersecting || revealed.has(element)) return;
          // Animation transforms can cross the observer boundary themselves.
          // Stop observing before animating so visible content never hides again.
          revealed.add(element);
          observer.unobserve(element);

          const directionClass = entry.boundingClientRect.top < 0
            ? "scroll-reveal-from-top"
            : "scroll-reveal-from-bottom";
          element.classList.remove("scroll-revealed", "scroll-reveal-from-top", "scroll-reveal-from-bottom");
          element.classList.add("scroll-reveal-pending", directionClass);

          const frameId = window.requestAnimationFrame(() => {
            frameIds.delete(element);
            element.classList.remove("scroll-reveal-pending");
            element.classList.add("scroll-revealed");
          });
          frameIds.set(element, frameId);
        });
      },
      { rootMargin: "0px 0px -10% 0px", threshold: 0 },
    );

    pending.forEach((element) => observer.observe(element));
    return () => {
      frameIds.forEach((frameId) => window.cancelAnimationFrame(frameId));
      observer.disconnect();
      pending.forEach((element) => {
        element.classList.remove("scroll-reveal-pending", "scroll-revealed", "scroll-reveal-from-top", "scroll-reveal-from-bottom");
        element.style.removeProperty("--scroll-reveal-delay");
      });
    };
  }, [pathname]);

  return null;
}
