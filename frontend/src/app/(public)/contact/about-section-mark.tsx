/** Bespoke marks for the three chapters of Jahan Bastan's introduction. */
export function AboutSectionMark({ chapter }: { chapter: string }) {
  return <svg viewBox="0 0 28 28" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
    {chapter === "story" ? <>
      <path d="M6 4h13l3 4-3 4H9a4 4 0 0 0 0 8h13" />
      <path d="M6 4v8h5M19 4v8M6 8h10M13 16h9M15 24h7" />
      <circle cx="6" cy="4" r="2" fill="#f2efea" />
      <circle cx="22" cy="20" r="2" fill="#f2efea" />
    </> : chapter === "values" ? <>
      <path d="m14 3 6 4v7l-6-4-6 4V7Z" fill="#f2efea" />
      <path d="m8 10-6 4v7l6 4 6-4v-7M20 10l6 4v7l-6 4-6-4" />
      <path d="m2 14 6 4 6-4 6 4 6-4M8 18v7M20 18v7M14 3v7" />
    </> : <>
      <path d="M5 10V4h6M17 4h6v6M23 18v6h-6M11 24H5v-6" />
      <path d="M9 10h10M9 14h5M9 19l3 1 7-7" />
      <path d="M9 24h10" strokeWidth="2.5" />
    </>}
  </svg>;
}
