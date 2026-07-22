import { test as base, expect } from "@playwright/test";
import { ROLES } from "../roles.mjs";
import { createCollectionAndUpload, waitForPlayer, uploadSubtitle } from "../seed.mjs";

// Worker-scoped: one COMPLETE, playable video that also has a .vtt subtitle track,
// so captions (row40) and subtitle download (row48) can be exercised. Seeded once.
export const test = base.extend({
  subtitledVideo: [
    async ({ browser }, use) => {
      const ctx = await browser.newContext({ storageState: ROLES.superuser.storageState });
      const page = await ctx.newPage();
      const { watchUrl } = await createCollectionAndUpload(page);
      await waitForPlayer(page, watchUrl);
      await uploadSubtitle(page, watchUrl);
      await page.close();
      await ctx.close();
      await use({ watchUrl });
    },
    { scope: "worker", timeout: 260_000 },
  ],
});

export { expect };
