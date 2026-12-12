"use client";

import { useState, type FormEvent } from "react";

import { formatPersianDateTime } from "@/lib/persian-date";

type Ticket = {
  trackingNumber: string;
  status: string;
  messages: { id: string; from: "support" | "customer"; text: string; occurredAt: string }[];
};

const labels: Record<string, string> = {
  NEW: "جدید",
  TRIAGED: "در حال بررسی",
  IN_PROGRESS: "در حال رسیدگی",
  WAITING_CUSTOMER: "منتظر پاسخ شما",
  WAITING_EXTERNAL: "در حال پیگیری",
  RESOLVED: "حل‌شده",
  CLOSED: "بسته",
  REOPENED: "بازشده",
};

export function AvinaSupportTicket({
  id,
  request,
}: {
  id: number;
  request: (path: string, options?: RequestInit) => Promise<Response | null>;
}) {
  const [ticket, setTicket] = useState<Ticket | null>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [reply, setReply] = useState("");
  const [replyKey, setReplyKey] = useState("");
  const path = `/account/support-requests/${id}/avina`;

  async function update(method: "GET" | "POST", body?: string) {
    setBusy(true);
    setError("");
    try {
      const result = await request(path, {
        method,
        ...(body ? { headers: { "Content-Type": "application/json" }, body } : {}),
      });
      if (!result?.ok) throw new Error();
      setTicket(await result.json() as Ticket | null);
      return true;
    } catch {
      setError("ارتباط با پشتیبانی برقرار نشد. دوباره تلاش کنید.");
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const key = replyKey || crypto.randomUUID();
    setReplyKey(key);
    if (await update("POST", JSON.stringify({ idempotency_key: key, text: reply }))) {
      setReply("");
      setReplyKey("");
    }
  }

  return (
    <div className="mt-4 space-y-3 border-t border-border pt-4">
      <button type="button" disabled={busy} onClick={() => void update("GET")}
        className="font-bold text-brand underline disabled:opacity-60">
        بررسی وضعیت و پاسخ پشتیبانی
      </button>
      {error && <p role="alert" className="text-sm text-brand">{error}</p>}
      {ticket === null && (
        <button type="button" disabled={busy} onClick={() => void update("POST")}
          className="mr-3 font-bold text-brand underline disabled:opacity-60">ارسال درخواست</button>
      )}
      {ticket && (
        <>
          <p className="text-sm text-muted">کد پیگیری <bdi>{ticket.trackingNumber}</bdi> · {labels[ticket.status] ?? "در حال بررسی"}</p>
          {ticket.messages.length > 0 && (
            <ul className="space-y-2">
              {ticket.messages.map(message => (
                <li key={message.id} className="rounded-xl border border-border p-3 text-sm">
                  <strong>{message.from === "support" ? "پشتیبانی" : "شما"}</strong>
                  <time className="ms-2 text-xs text-muted">{formatPersianDateTime(message.occurredAt)}</time>
                  <p className="mt-2 whitespace-pre-wrap">{message.text}</p>
                </li>
              ))}
            </ul>
          )}
          {ticket.status !== "CLOSED" && (
            <form onSubmit={send} className="grid gap-2">
              <label className="grid gap-2 text-sm font-bold text-brand">
                پاسخ شما
                <textarea className="rounded-xl border border-border p-3" required minLength={2} maxLength={2000}
                  value={reply} onChange={event => {setReply(event.target.value); setReplyKey("");}} />
              </label>
              <button type="submit" disabled={busy || reply.trim().length < 2}
                className="w-fit rounded-xl bg-brand px-4 py-2 text-sm font-bold text-white disabled:opacity-60">ارسال پاسخ</button>
            </form>
          )}
        </>
      )}
    </div>
  );
}
