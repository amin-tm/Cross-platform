import { and, eq, gt, sql } from "drizzle-orm";
import { after } from "next/server";
import { db } from "@/db";
import { transferFiles, transfers } from "@/db/schema";
import { apiError, rateLimited } from "@/lib/transfer-server";
import { createDownloadUrl, isStorageConfigured } from "@/lib/storage";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const FILE_ID = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;

export async function GET(request: Request, { params }: { params: Promise<{ code: string }> }) {
  try {
    if (rateLimited(request, "download", 240)) return apiError("لطفاً کمی صبر کنید.", 429);
    const { code } = await params;
    if (!/^\d{6}$/.test(code)) return apiError("فایل در دسترس نیست یا زمان دریافت به پایان رسیده است.", 404);
    const requestedId = new URL(request.url).searchParams.get("file");
    const fileMatch = requestedId && FILE_ID.test(requestedId) ? eq(transferFiles.id, requestedId) : sql`false`;
    const [download] = await db
      .select({
        transferId: transfers.id,
        file: { name: transferFiles.name, storageName: transferFiles.storageName },
      })
      .from(transfers)
      .leftJoin(transferFiles, and(fileMatch, eq(transferFiles.transferId, transfers.id), eq(transferFiles.status, "ready")))
      .where(and(eq(transfers.code, code), eq(transfers.status, "ready"), gt(transfers.expiresAt, new Date())))
      .limit(1);
    if (!download) return apiError("فایل در دسترس نیست یا زمان دریافت به پایان رسیده است.", 404);
    if (!requestedId) return apiError("برای دانلود، شناسهٔ فایل لازم است. از دکمهٔ کنار هر فایل استفاده کنید.");
    const { transferId, file } = download;
    if (!file) return apiError("فایل پیدا نشد.", 404);
    if (!isStorageConfigured()) return apiError("فضای ذخیره‌سازی Supabase پیکربندی نشده است.", 500);
    const signed = await createDownloadUrl(transferId, file.storageName, file.name, 120);
    after(async () => {
      try {
        await db.update(transfers).set({ downloads: sql`${transfers.downloads} + 1` }).where(eq(transfers.id, transferId));
      } catch (error) {
        console.error("Count download:", error);
      }
    });
    return Response.redirect(signed, 302);
  } catch (error) {
    console.error("Download:", error);
    return apiError("دریافت فایل ممکن نشد. دوباره تلاش کنید.", 500);
  }
}
