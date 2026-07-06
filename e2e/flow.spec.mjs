import { test, expect } from "@playwright/test";

const OVS = "http://ovs.odl.local:8089";
const MOCK = "http://mock-dropbox.odl.local:8090";

// Full browser e2e: real Keycloak login in the browser, then drive the *real* OVS
// upload endpoint (the one the "Add Videos from Dropbox" button calls) from the
// authenticated browser session, then verify the pipeline reaches COMPLETE and a
// MinIO playback URL resolves. Requires /etc/hosts aliases + the harness stack up.
test.setTimeout(180000);

async function csrfToken(context) {
  const cookies = await context.cookies();
  const c = cookies.find((x) => x.name === "csrftoken");
  return c ? c.value : "";
}

test("keycloak login -> upload -> COMPLETE -> playback src resolves", async ({ page, context }) => {
  // 1. Keycloak login (admin@ovs.local is in the Admin group -> Django superuser)
  await page.goto(`${OVS}/auth/login/keycloak/`);
  await page.fill("#username", "admin@ovs.local");
  await page.fill("#password", "Admin@12345");
  await page.click("#kc-login");
  await expect(page).toHaveURL(/ovs\.odl\.local/);
  await page.waitForTimeout(1500);

  const token = await csrfToken(context);
  const headers = { "X-CSRFToken": token, Referer: OVS, "Content-Type": "application/json" };

  // 2. Create a collection (owned by the logged-in superuser)
  let r = await page.request.post(`${OVS}/api/v0/collections/`, {
    headers,
    data: { title: "e2e-browser", view_lists: [], admin_lists: [] },
  });
  expect(r.ok(), `create collection failed: ${r.status()} ${await r.text()}`).toBeTruthy();
  const collectionKey = (await r.json()).key;

  // 3. Upload a file to mock-dropbox from the browser (as the chooser shim would)
  const up = await page.request.post(`${MOCK}/upload`, {
    multipart: { file: { name: "clip.mp4", mimeType: "video/mp4", buffer: Buffer.from("e2e-bytes-" + Date.now()) } },
  });
  const { link, name } = await up.json();

  // 4. Trigger the real ingest endpoint the UI button posts to
  r = await page.request.post(`${OVS}/api/v0/upload_videos/`, {
    headers,
    data: {
      collection: collectionKey,
      files: [
        {
          link,
          name,
          bytes: 1024,
          icon: "https://www.dropbox.com/static/images/icon.png",
          thumbnailLink: "https://www.dropbox.com/static/images/thumb.png",
          isDir: false,
        },
      ],
    },
  });
  expect(r.ok(), `upload_videos failed: ${r.status()} ${await r.text()}`).toBeTruthy();
  const videoKey = Object.keys(await r.json())[0];

  // 5. Poll the real video detail until Complete (beat refreshes status every ~10s)
  await expect
    .poll(
      async () => {
        const d = await page.request.get(`${OVS}/api/v0/videos/${videoKey}/`);
        return d.ok() ? (await d.json()).status || "" : "";
      },
      { timeout: 150000, intervals: [2000, 3000, 5000] }
    )
    .toBe("Complete");

  // 6. A MinIO playback URL must be present and resolve (HTTP < 400). No frame decode.
  const detail = await (await page.request.get(`${OVS}/api/v0/videos/${videoKey}/`)).json();
  const urls = [...JSON.stringify(detail).matchAll(/http:\/\/ovs-minio\.odl\.local:9000\/[^"\\]+/g)].map((m) => m[0]);
  expect(urls.length, `no MinIO playback URL in video detail: ${JSON.stringify(detail)}`).toBeGreaterThan(0);
  const resp = await page.request.get(urls[0]);
  expect(resp.status(), `playback src ${urls[0]} did not resolve`).toBeLessThan(400);
});
