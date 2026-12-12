/** Keep a floating section nav inside its content, above unrelated sections. */
export function isSectionNavigationPinned(
  root: HTMLElement | null,
  headerHeight: number,
  navigationHeight: number,
): boolean {
  const scope = root?.parentElement;
  if (!root || !scope) return false;

  const endSection = scope.querySelector<HTMLElement>(
    "[data-section-navigation-end], [data-mobile-faq], #page-comments",
  );
  const end = Math.min(
    scope.getBoundingClientRect().bottom,
    endSection?.getBoundingClientRect().top ?? Infinity,
  );
  return root.getBoundingClientRect().top <= headerHeight
    && end > headerHeight + navigationHeight;
}
