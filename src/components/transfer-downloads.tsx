"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Clock3, Copy, Download, Link2, LoaderCircle, LockKeyhole, Plus, Share2 } from "lucide-react";
import { formatSize, type Transfer, type TransferFile } from "@/lib/shared";
import { FileGlyph, TransferCode } from "@/components/ui";

async function triggerBrowserDownload(url: string, filename: string, index: number) {
  const response = await fetch(url, { redirect: "follow" });
  if (!response.ok) throw new Error(`دانلود انجام نشد (خطای ${response.status.toLocaleString("fa-IR")}).`);
  const blob = await response.blob();
  const objectUrl = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = objectUrl;
  link.download = filename;
  link.rel = "noopener";
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(objectUrl), 60000);
  if (index >= 0) await new Promise((resolve) => setTimeout(resolve, 400));
}

export function TransferDownloads({ transfer }: { transfer: Transfer }) {
  const [now, setNow] = useState(() => Date.now());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 60000);
    return () => clearInterval(timer);
  }, []);
  const hoursLeft = Math.max(0, Math.ceil((new Date(transfer.expiresAt).getTime() - now) / 3600000));
  if (hoursLeft === 0) return <div className="receive-waiting"><div className="waiting-icon"><Clock3 size={32}/></div><h3>زمان دریافت به پایان رسیده است</h3><p>برای دریافت فایل‌ها، از فرستنده یک لینک جدید بخواهید.</p></div>;

  async function downloadAll() {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      for (let index = 0; index < transfer.files.length; index++) {
        const file = transfer.files[index];
        await triggerBrowserDownload(`/api/transfers/${transfer.code}/download?file=${file.id}`, file.name, index);
      }
    } catch (cause) { setError(cause instanceof Error ? cause.message : "دریافت کامل نشد."); }
    finally { setBusy(false); }
  }

  const url = (file: TransferFile) => `/api/transfers/${transfer.code}/download?file=${file.id}`;
  return <div className="download-panel"><div className="result-heading"><span className="result-check"><Download size={23}/></span><div><h2>فایل‌ها آمادهٔ دریافت‌اند</h2><p>{transfer.fileCount.toLocaleString("fa-IR")} فایل، بدون نصب و ثبت‌نام</p></div></div><div className="download-file-list">{transfer.files.map((file) => <div className="download-file" key={file.id}><FileGlyph name={file.name}/><div className="file-details"><b dir="auto">{file.name}</b><span dir="ltr">{formatSize(file.size)}</span></div><a href={url(file)} className="icon-button" aria-label={`دریافت ${file.name}`} title="دریافت فایل" download={file.name}><Download size={18}/></a></div>)}</div>{transfer.files.length === 1 ? <a href={url(transfer.files[0])} className="button button-primary full-width" download={transfer.files[0].name}><Download size={18}/>دریافت فایل<span className="download-total" dir="ltr">{formatSize(transfer.totalSize)}</span></a> : <button className="button button-primary full-width" onClick={downloadAll} disabled={busy}>{busy ? <LoaderCircle size={18} className="spin"/> : <Download size={18}/>}{busy ? "در حال دریافت…" : "دریافت همهٔ فایل‌ها"}<span className="download-total" dir="ltr">{formatSize(transfer.totalSize)}</span></button>}{error && <div className="inline-error" role="alert">{error}</div>}<div className="download-expiry"><LockKeyhole size={14}/><span>این فایل‌ها تا {hoursLeft.toLocaleString("fa-IR")} ساعت دیگر در دسترس‌اند.</span></div></div>;
}

export function TransferSuccess({ transfer, origin, onCopy, onReset }: {
  transfer: Transfer;
  origin: string;
  onCopy: (value: string) => void;
  onReset: () => void;
}) {
  const url = `${origin}/r/${transfer.code}`;
  const isText = transfer.textContent !== null;
  const resultHeading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    const heading = resultHeading.current;
    if (!heading || heading.closest('[role="dialog"]')) return;
    heading.focus({ preventScroll: true });
    window.scrollTo({ top: 0, behavior: "instant" });
  }, []);

  async function share() {
    try {
      if (navigator.share) {
        await navigator.share({ title: isText ? "دریافت متن با پُل" : "دریافت فایل با پُل", url });
        return;
      }
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return;
    }
    onCopy(url);
  }

  return (
    <div className="share-result share-link-result">
      <div className="result-heading" role="status">
        <span className="result-check"><Check size={24}/></span>
        <div>
          <h2 ref={resultHeading} tabIndex={-1}>{isText ? "متن آمادهٔ دریافت است" : "فایل‌ها با موفقیت ارسال شدند!"}</h2>
        </div>
      </div>
      <TransferCode
        code={transfer.code}
        label="کد دریافت"
        instructions="این کد را به گیرنده بدهید."
        caption="اعتبار تا ۲۴ ساعت"
        onCopy={onCopy}
      />
      <div className="share-url" role="group" aria-label="لینک دریافت">
        <Link2 size={17} aria-hidden="true"/>
        <span className="share-url-value" dir="ltr" title={url}>{url}</span>
      </div>
      <div className="share-actions">
        <button className="button button-outline" aria-label="کپی لینک دریافت" onClick={() => onCopy(url)}><Copy size={16}/>کپی لینک</button>
        <button className="button button-outline" aria-label="اشتراک‌گذاری لینک" onClick={share}><Share2 size={17}/>اشتراک لینک</button>
      </div>
      <button type="button" className="button new-transfer-button" onClick={onReset}><Plus size={18} aria-hidden="true"/>{isText ? "ارسال متن جدید" : "انتقال جدید"}</button>
    </div>
  );
}
