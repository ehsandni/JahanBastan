import type { ReactNode, SVGProps } from "react";

export type AccountPanelIconName = "profile" | "tickets" | "trips" | "passengers" | "visa" | "support" | "wallet" | "logout" | "empty";

export function AccountPanelIcon({ name, ...props }: SVGProps<SVGSVGElement> & { name: AccountPanelIconName }) {
  const paths: Record<AccountPanelIconName, ReactNode> = {
    profile: <><circle cx="12" cy="8" r="3.5" /><path d="M4.5 21v-2a7.5 7.5 0 0 1 15 0v2" /></>,
    tickets: <><path d="M4 4h16v6a2 2 0 0 0 0 4v6H4v-6a2 2 0 0 0 0-4V4Z" /><path d="M15 4v3m0 4v2m0 4v3M7 8h4m-4 4h3m-3 4h4" /></>,
    trips: <><rect x="4" y="7" width="16" height="14" rx="2" /><path d="M9 7V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v3M8 11v6m8-6v6M8 21v1m8-1v1" /></>,
    passengers: <><circle cx="9" cy="8" r="3" /><path d="M3 21v-3a6 6 0 0 1 12 0v3M16 5a3 3 0 0 1 0 6m2 3a5 5 0 0 1 3 4v3" /></>,
    visa: <><rect x="4" y="3" width="16" height="19" rx="2" /><circle cx="12" cy="10" r="4" /><path d="M8 10h8m-4-4c-2 2-2 6 0 8 2-2 2-6 0-8ZM9 18h6" /></>,
    support: <><path d="M4 14V10a8 8 0 0 1 16 0v4M5 11H3v7h4v-7H5Zm14 0h2v7h-4v-7h2ZM19 18v1a3 3 0 0 1-3 3h-3" /></>,
    wallet: <><path d="M20 8H5a2 2 0 0 1 0-4h13v4M3 6v14a1 1 0 0 0 1 1h16V8" /><path d="M20 12h-5v5h5m-3-2.5h.01" /></>,
    logout: <><path d="M10 4H4v16h6m4-13 5 5-5 5m-6-5h11" /></>,
    empty: <><path d="M4 5h16v16H4zM8 3v4m8-4v4M4 10h16m-12 5h8" /></>,
  };
  return <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" {...props}>{paths[name]}</svg>;
}
