"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Clock3, Copy, Download, Link2, LockKeyhole, Plus, Share2 } from "lucide-react";
import { formatSize, type Transfer, type TransferFile } from "@/lib/shared";
import { FileGlyph, TransferCode } from "@/components/ui";

// Browsers can drop downloads started in one large burst. Start them in small batches.
const DOWNLOAD_BATCH_SIZE = 8;
const DOWNLOAD_BATCH_INTERVAL_MS = 1050;

function downloadUrl(code: string, file: TransferFile) {
  return `/api/transfers/${code}/download?file=${file.id}`;
}

function triggerBrowserDownload(code: string, file: TransferFile) {
  const link = document.createElement("a");
  link.href = downloadUrl(code, file);
  link.download = file.name;
  document.body.appendChild(link);
  link.click();
  link.remove();
}

export function TransferDownloads({ transfer, autoDownload = false }: { transfer: Transfer; autoDownload?: boolean }) {
  const [now, setNow] = useState(() => Date.now());
  const [startingDownloads, setStartingDownloads] = useState(false);
  const autoDownloadedFile = useRef<string | null>(null);
  const downloadTimer = useRef<number | null>(null);
  const singleFile = transfer.files.length === 1 ? transfer.files[0] : undefined;

  useEffect(() => {
    if (!autoDownload || !singleFile || autoDownloadedFile.current === singleFile.id ||
      Date.parse(transfer.expiresAt) <= Date.now()) return;

    autoDownloadedFile.current = singleFile.id;
    triggerBrowserDownload(transfer.code, singleFile);
  }, [autoDownload, singleFile, transfer.code, transfer.expiresAt]);

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 60000);
    return () => {
      clearInterval(timer);
      if (downloadTimer.current !== null) window.clearTimeout(downloadTimer.current);
    };
  }, []);
  const hoursLeft = Math.max(0, Math.ceil((new Date(transfer.expiresAt).getTime() - now) / 3600000));
  if (hoursLeft === 0) return <div className="receive-waiting"><div className="waiting-icon"><Clock3 size={32}/></div><h3>زمان دریافت به پایان رسیده است</h3><p>برای دریافت فایل‌ها، از فرستنده یک لینک جدید بخواهید.</p></div>;

  function downloadAll() {
    if (downloadTimer.current !== null) return;
    const { code, files } = transfer;
    function startBatch(offset: number) {
      const end = Math.min(offset + DOWNLOAD_BATCH_SIZE, files.length);
      for (let index = offset; index < end; index++) triggerBrowserDownload(code, files[index]);
      if (end < files.length) {
        downloadTimer.current = window.setTimeout(() => startBatch(end), DOWNLOAD_BATCH_INTERVAL_MS);
      } else {
        downloadTimer.current = null;
        setStartingDownloads(false);
      }
    }

    if (files.length > DOWNLOAD_BATCH_SIZE) setStartingDownloads(true);
    startBatch(0);
  }

  const total = <span className="download-total" dir="ltr">{formatSize(transfer.totalSize)}</span>;
  return (
    <div className="download-panel">
      <div className="result-heading">
        <span className="result-check"><Download size={23}/></span>
        <div><h2>فایل‌ها آمادهٔ دریافت‌اند</h2><p>{transfer.fileCount.toLocaleString("fa-IR")} فایل، بدون نصب و ثبت‌نام</p></div>
      </div>
      <div className="download-file-list">
        {transfer.files.map((file) => (
          <div className="download-file" key={file.id}>
            <FileGlyph name={file.name}/>
            <div className="file-details"><b dir="auto">{file.name}</b><span dir="ltr">{formatSize(file.size)}</span></div>
            <a href={downloadUrl(transfer.code, file)} className="icon-button" aria-label={`دریافت ${file.name}`} title="دریافت فایل" download={file.name}><Download size={18}/></a>
          </div>
        ))}
      </div>
      {singleFile ? (
        <a href={downloadUrl(transfer.code, singleFile)} className="button button-primary full-width" download={singleFile.name}>
          <Download size={18}/>دریافت فایل{total}
        </a>
      ) : (
        <button type="button" className="button button-primary full-width" onClick={downloadAll} disabled={startingDownloads}>
          <Download size={18}/>{startingDownloads ? "در حال شروع دانلودها…" : "دریافت همهٔ فایل‌ها"}{total}
        </button>
      )}
      <div className="download-expiry"><LockKeyhole size={14}/><span>این فایل‌ها تا {hoursLeft.toLocaleString("fa-IR")} ساعت دیگر در دسترس‌اند.</span></div>
    </div>
  );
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
