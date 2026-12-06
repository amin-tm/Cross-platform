"use client";

import { useState, type FormEvent } from "react";
import { LoaderCircle, Send } from "lucide-react";
import { api } from "@/lib/client";
import type { Transfer } from "@/lib/shared";
import { TransferSuccess } from "@/components/transfer-downloads";

export default function TextTransfer({ origin, onCopy, onComplete }: {
  origin: string;
  onCopy: (value: string) => void;
  onComplete: (transfer: Transfer) => void;
}) {
  const [text, setText] = useState("");
  const [transfer, setTransfer] = useState<Transfer | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const value = text.trim();
    if (!value || busy) return;

    setBusy(true);
    setError("");

    try {
      const result = await api<Transfer>("/api/transfers", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          kind: "send",
          textContent: value,
        }),
      });

      setTransfer(result);
      onComplete(result);
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "ارسال متن انجام نشد."
      );
    } finally {
      setBusy(false);
    }
  }

  function reset() {
    setText("");
    setTransfer(null);
    setError("");
  }

  if (transfer) {
    return <TransferSuccess transfer={transfer} origin={origin} onCopy={onCopy} onReset={reset}/>;
  }

  return (
    <form className="text-composer" onSubmit={submit}>
      <label className="form-label" htmlFor="transfer-text">
        متن موردنظر
      </label>

      <textarea
        id="transfer-text"
        className="form-textarea"
        rows={4}
        maxLength={20000}
        value={text}
        onChange={(event) => setText(event.target.value)}
        placeholder="متن را بنویسید یا بچسبانید…"
        dir={text ? "auto" : "rtl"}
        required
      />

      <div className="character-count" dir="ltr">
        {text.length.toLocaleString("fa-IR")} / {(20000).toLocaleString("fa-IR")}
      </div>

      {error && (
        <p className="inline-error" role="alert">
          {error}
        </p>
      )}

      <button
        type="submit"
        className="button button-primary full-width"
        disabled={busy || !text.trim()}
      >
        {busy ? (
          <LoaderCircle className="spin" size={17} />
        ) : (
          <Send size={17} />
        )}
        {busy ? "در حال آماده‌سازی..." : "ایجاد کد ارسال متن"}
      </button>
    </form>
  );
}
