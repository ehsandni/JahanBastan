"use client";

import dynamic from "next/dynamic";

export const AccountForm = dynamic(
  () => import("./account-form").then((module) => module.AccountForm),
  { loading: () => <p role="status" className="p-4 text-center text-sm">در حال بارگذاری فرم ورود…</p> },
);
