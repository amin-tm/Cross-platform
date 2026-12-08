
"use client";

import { useEffect, useState, type FormEvent } from "react";
import {
  ArrowLeft,
  CircleAlert,
  KeyRound,
  LoaderCircle,
  LockKeyhole,
  Copy,
  Check,
} from "lucide-react";
import { api, copyText } from "@/lib/client";
import { normalizeCode, toLatinDigits, toPersianDigits, type Transfer } from "@/lib/shared";
import { TransferDownloads } from "@/components/transfer-downloads";

export default function ReceivePanel() {
  const [code, setCode] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [transfer, setTransfer] = useState<Transfer | null>(null);
  const [copied, setCopied] = useState(false);

  const pendingCode = transfer?.status === "pending" ? transfer.code : null;
  useEffect(() => {
    if (!pendingCode) return;
    const controller = new AbortController();
    let inFlight = false;
    const timer = setInterval(async () => {
      if (document.hidden || inFlight) return;
      inFlight = true;
      try {
        const next = await api<Transfer>(`/api/transfers/${pendingCode}`, { signal: controller.signal });
        if (controller.signal.aborted) return;
        setTransfer(next);
        setError("");
      } catch (cause) {
        if (!controller.signal.aborted) {
          setError(cause instanceof Error ? cause.message : "اتصال برقرار نشد.");
        }
      } finally {
        inFlight = false;
      }
    }, 2000);

    return () => { controller.abort(); clearInterval(timer); };
  }, [pendingCode]);

  async function receive(event: FormEvent) {
    event.preventDefault();
    if (code.length !== 6) return;

    setLoading(true);
    setError("");
    setCopied(false);

    try {
      const result = await api<Transfer>(
        `/api/transfers/${code}`
      );

      if (
        result.kind === "inbox" &&
        result.status === "pending"
      ) {
        window.location.assign(`/r/${code}`);
        return;
      }

      setTransfer(result);
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "کد اتصال معتبر نیست."
      );
    } finally {
      setLoading(false);
    }
  }

  async function copyReceivedText() {
    if (typeof transfer?.textContent !== "string") return;

    try {
      await copyText(transfer.textContent);
      setCopied(true);
      setError("");
    } catch {
      setError("کپی متن انجام نشد.");
    }
  }

  function reset() {
    setTransfer(null);
    setCode("");
    setCopied(false);
    setError("");
  }

  if (transfer?.status === "ready") {
    const isText =
      typeof transfer.textContent === "string";

    return (
      <div className="receive-result">
        {isText ? (
          <div className="received-message">
            <h3 id="received-message-title">متن دریافت‌شده</h3>
            <div className="received-text" role="region" aria-labelledby="received-message-title" dir="auto" tabIndex={0}>{transfer.textContent}</div>

            <button
              type="button"
              className="button button-primary"
              onClick={copyReceivedText}
            >
              {copied ? (
                <Check size={17} />
              ) : (
                <Copy size={17} />
              )}
              {copied ? "کپی شد" : "کپی متن"}
            </button>
          </div>
        ) : (
          <TransferDownloads transfer={transfer} autoDownload />
        )}

        {error && (
          <div className="inline-error" role="alert">
            <CircleAlert size={15} />
            {error}
          </div>
        )}

        <button
          className="transfer-back"
          onClick={reset}
        >
          <ArrowLeft size={15} aria-hidden="true"/><span>کد دیگر</span>
        </button>
      </div>
    );
  }

  if (transfer) {
    return (
      <div className="receive-waiting">
        <div className="waiting-icon">
          <LoaderCircle size={32} className="spin" />
        </div>

        <h3>منتظر فایل‌های فرستنده هستیم</h3>
        <p>
          فایل‌ها پس از ارسال نمایش داده می‌شوند.
        </p>

        <span className="waiting-code" dir="ltr">
          {toPersianDigits(transfer.code)}
        </span>

        <button
          className="transfer-back"
          onClick={reset}
        >
          <ArrowLeft size={15} aria-hidden="true"/><span>کد دیگر</span>
        </button>

        {error && (
          <div className="inline-error">{error}</div>
        )}
      </div>
    );
  }

  return (
    <form className="receive-panel" onSubmit={receive}>
      <div className="receive-icon">
        <KeyRound size={31} strokeWidth={1.6} />
      </div>

      <h3>ورود کد اتصال</h3>

      <p>
        کد ۶ رقمی روی کامپیوتر یا کدی را که فرستنده به شما داده وارد کنید.
      </p>

      <label
        htmlFor="receive-code"
        className="receive-code-label"
      >
        کد اتصال
      </label>

      <input
        className="receive-code-input"
        id="receive-code"
        value={toPersianDigits(code)}
        placeholder="— — — — — —"
        inputMode="numeric"
        autoComplete="off"
        dir="ltr"
        onChange={(event) => {
          const value = toLatinDigits(event.target.value);
          const linkCode = value.match(/\/r\/(\d{6})/);

          setCode(
            linkCode
              ? linkCode[1]
              : normalizeCode(value)
          );

          setError("");
        }}
      />

      <button
        className="button button-primary"
        type="submit"
        disabled={code.length !== 6 || loading}
      >
        {loading ? (
          <LoaderCircle size={17} className="spin" />
        ) : (
          <ArrowLeft size={17} />
        )}
        ادامه
      </button>

      {error && (
        <div className="inline-error" role="alert">
          <CircleAlert size={15} />
          {error}
        </div>
      )}

      <div className="receive-note">
        <LockKeyhole size={13} />
        دریافت امن، بدون حساب کاربری
      </div>
    </form>
  );
}
