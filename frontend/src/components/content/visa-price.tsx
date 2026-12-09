import { CURRENCY_OPTIONS } from "@/lib/currency";
import { visaPriceParts, type VisaPricePart } from "@/lib/visa-price";
import styles from "./visa-price.module.css";

export function VisaPrice({ basePrice, currency, components }: { basePrice: string | null; currency: string; components?: VisaPricePart[] | null }) {
  const parts = visaPriceParts(basePrice, currency, components);
  if (!parts.length) return <span>استعلام هزینه</span>;
  return <span className={styles.price} tabIndex={parts.length > 1 ? 0 : undefined}>
    {parts.map((part, index) => {
      const option = CURRENCY_OPTIONS.find(option => option.code === part.currency);
      const amount = Number(part.amount).toLocaleString("fa-IR", { maximumFractionDigits: 20 });
      return <span className={styles.part} key={index}>
        {index > 0 ? <span className={styles.plus} aria-label="به‌علاوه">+</span> : null}
        <span className={styles.amount} aria-label={`${amount} ${option?.label ?? part.currency}`}>
          <bdi>{amount}</bdi><span aria-hidden="true">{option?.symbol ?? part.currency}</span>
        </span>
      </span>;
    })}
  </span>;
}
