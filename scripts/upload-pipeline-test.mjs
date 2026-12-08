import { chromium } from "@playwright/test";
import assert from "node:assert/strict";

const base = process.env.TEST_URL || "http://127.0.0.1:3000";
const browser = await chromium.launch({ channel: process.env.TEST_BROWSER_CHANNEL });
const files = Array.from({ length: 6 }, (_, index) => {
  const buffer = Buffer.from(`Upload pipeline file ${index}`);
  return { id: String(index), name: `file-${index}.txt`, mimeType: "text/plain", size: buffer.length, buffer };
});
const transfer = {
  id: "pipeline-transfer", code: "859463", kind: "send", status: "pending", textContent: null,
};
const releaseInitialVerifications = Promise.withResolvers();
const uploaded = new Set();
const verified = new Set();
let initialVerifications = 0;
let failOnce = true;
let completeRequests = 0;

try {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, serviceWorkers: "block" });
  await page.route("**/api/transfers", (route) => route.fulfill({
    json: route.request().method() === "GET" ? { transfers: [] } : transfer,
  }));
  await page.route("**/api/transfers/*/files*", async (route) => {
    const request = route.request();
    const body = request.postDataJSON();
    if (new URL(request.url()).searchParams.get("action") !== "finish") {
      const file = files.find((item) => item.name === body.name);
      assert(file);
      await route.fulfill({ json: { id: file.id, upload: { signedUrl: `${base}/test-file/${file.id}` } } });
      return;
    }

    assert(uploaded.has(body.fileId));
    if (initialVerifications < 3) {
      initialVerifications++;
      await releaseInitialVerifications.promise;
    }
    if (body.fileId === "0" && failOnce) {
      failOnce = false;
      await route.fulfill({ status: 503, json: { error: "تأیید آزمایشی ناموفق بود." } });
      return;
    }
    verified.add(body.fileId);
    await route.fulfill({ json: { ok: true } });
  });
  await page.route("**/test-file/*", async (route) => {
    const request = route.request();
    const file = files[Number(new URL(request.url()).pathname.split("/").at(-1))];
    assert.deepEqual(request.postDataBuffer(), file.buffer);
    assert(!uploaded.has(file.id), "A stored file must not be uploaded again");
    uploaded.add(file.id);
    await route.fulfill({ status: 200 });
  });
  await page.route("**/api/transfers/*/complete", (route) => {
    completeRequests++;
    assert.equal(verified.size, files.length);
    return route.fulfill({ json: { ...transfer, status: "ready", fileCount: files.length, files } });
  });

  await page.goto(base);
  await page.locator('input[type="file"]').setInputFiles(files.map(({ name, mimeType, buffer }) => ({ name, mimeType, buffer })));
  await page.getByRole("button", { name: "ارسال فایل‌ها", exact: true }).click();
  await page.waitForFunction(() => document.querySelector(".progress-track")?.getAttribute("aria-valuenow") === "99", undefined, { timeout: 10000 });
  assert.equal(uploaded.size, files.length, "The next files can upload while verification waits");
  assert.equal(initialVerifications, 3, "The number of simultaneous verifications stays bounded");
  assert.equal(completeRequests, 0, "The transfer is pending until verification finishes");
  releaseInitialVerifications.resolve();

  await page.getByText("تأیید آزمایشی ناموفق بود.").waitFor();
  await page.getByRole("button", { name: "ادامه ارسال", exact: true }).click();
  await page.getByRole("heading", { name: "فایل‌ها با موفقیت ارسال شدند!", exact: true }).waitFor();
  assert.equal(completeRequests, 1);
  console.log("PASS: six files uploaded while the first three verifications waited; retry preserved stored files");
  await page.close();
} finally {
  releaseInitialVerifications.resolve();
  await browser.close();
}
