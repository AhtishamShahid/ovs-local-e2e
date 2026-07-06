// Opens a REAL browser window for manual UI testing of the OVS flow.
// It (1) blocks Dropbox's real dropins.js and (2) injects a window.Dropbox shim,
// so the "Add Videos from Dropbox" button opens a normal file picker that uploads
// to the local mock-dropbox and drives the real OVS pipeline.
//
// Run:  cd ~/Desktop/mit/ovs-local-e2e/e2e && node manual-ui.mjs
import { chromium } from "@playwright/test";

const OVS = "http://ovs.odl.local:8089";
const MOCK = "http://mock-dropbox.odl.local:8090";

const SHIM = `
window.__mockDropboxUpload = async (file) => {
  const fd = new FormData(); fd.append("file", file);
  const r = await fetch("${MOCK}/upload", { method: "POST", body: fd });
  return r.json();
};
window.Dropbox = {
  isBrowserSupported: () => true,
  choose: async (opts) => {
    const input = document.createElement("input");
    input.type = "file"; input.accept = "video/*,*/*";
    input.onchange = async () => {
      const res = await window.__mockDropboxUpload(input.files[0]);
      opts.success([{ link: res.link, name: res.name, bytes: input.files[0].size,
        icon: "https://www.dropbox.com/static/images/icon.png",
        thumbnailLink: "https://www.dropbox.com/static/images/thumb.png", isDir: false }]);
    };
    input.click();
  },
};
`;

const browser = await chromium.launch({ headless: false, slowMo: 150 });
const context = await browser.newContext();
// Keep the real Dropbox SDK from overwriting our shim.
await context.route(/dropbox\.com\/static\/api\/2\/dropins\.js/, (r) => r.abort());
await context.addInitScript(SHIM);
const page = await context.newPage();

// Keycloak login (superuser so the upload button is available).
await page.goto(`${OVS}/auth/login/keycloak/`);
await page.fill("#username", "admin@ovs.local");
await page.fill("#password", "Admin@12345");
await page.click("#kc-login");
await page.waitForURL(/ovs\.odl\.local/, { timeout: 30000 });

// Create a fresh collection and open its page so the upload button is present.
const cookies = await context.cookies();
const csrf = (cookies.find((c) => c.name === "csrftoken") || {}).value || "";
const stamp = new Date().toISOString().slice(11, 19);
const r = await page.request.post(`${OVS}/api/v0/collections/`, {
  headers: { "X-CSRFToken": csrf, Referer: OVS, "Content-Type": "application/json" },
  data: { title: `manual-ui ${stamp}`, view_lists: [], admin_lists: [] },
});
const key = (await r.json()).key;
await page.goto(`${OVS}/collections/${key}/`);

console.log("\n==================== READY ====================");
console.log(`Collection open: ${OVS}/collections/${key}/`);
console.log('Click "Add Videos from Dropbox", pick ANY local file.');
console.log("It uploads to the mock, transcodes (faked), and moves to Complete.");
console.log("MinIO console: http://localhost:9001 (minioadmin/minioadmin)");
console.log("Close the browser window (or Ctrl+C) when done.");
console.log("===============================================\n");

await page.waitForEvent("close", { timeout: 0 }).catch(() => {});
await browser.close();
