import Link from "next/link";
import { AccountPanelIcon, type AccountPanelIconName } from "./account-panel-icon";
import styles from "./account-dashboard-mobile.module.css";

export function AccountEmptyState({ title, description, desktopDescription, icon = "empty", action }: {
  title: string;
  description: string;
  desktopDescription?: string;
  icon?: AccountPanelIconName;
  action?: { label: string } & ({ href: string } | { onClick: () => void });
}) {
  return <div className={`${styles.empty} grid min-h-60 place-items-center rounded-2xl border border-dashed border-border bg-white p-7 text-center`}>
    <div>
      <div className={`${styles.emptySymbol} mx-auto mb-3 grid size-14 place-items-center rounded-full bg-surface-muted text-2xl text-brand`} aria-hidden>
        <span className={styles.desktopIcon}>✦</span>
        <span className={styles.mobileIcon}><AccountPanelIcon name={icon} /></span>
      </div>
      <h3 className="font-black text-brand">{title}</h3>
      <p className="mt-2 max-w-md text-sm leading-7 text-muted">{desktopDescription ? <><span className={styles.desktopLabel}>{desktopDescription}</span><span className={styles.mobileLabel}>{description}</span></> : description}</p>
      {action && ("href" in action
        ? <Link className={styles.emptyAction} href={action.href}>{action.label}</Link>
        : <button className={styles.emptyAction} onClick={action.onClick} type="button">{action.label}</button>)}
    </div>
  </div>;
}
