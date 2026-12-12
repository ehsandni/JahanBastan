export function PurchaseSteps({ labels, current, canOpen, onOpen }: {
  labels: string[];
  current: number;
  canOpen: (index: number) => boolean;
  onOpen: (index: number) => void;
}) {
  return <nav aria-label="مراحل خرید" className="rounded-2xl border border-border bg-white p-4 text-brand">
    <p className="mb-3 text-sm font-bold">مرحلهٔ {(current + 1).toLocaleString("fa-IR")} از {labels.length.toLocaleString("fa-IR")} · {labels[current]}</p>
    <ol className="flex gap-1">{labels.map((label, index) => (
      <li className="min-w-0 flex-1" key={label}>
        <button type="button" aria-label={label} aria-current={index === current ? "step" : undefined}
          disabled={!canOpen(index)} onClick={() => onOpen(index)}
          className="w-full py-2 text-start text-xs font-bold focus-visible:outline-brand">
          <span className={`mb-2 block h-1.5 rounded-full ${index <= current ? "bg-brand" : "bg-brand/15"}`} />
          <span className="hidden sm:inline">{label}</span>
        </button>
      </li>
    ))}</ol>
  </nav>;
}
