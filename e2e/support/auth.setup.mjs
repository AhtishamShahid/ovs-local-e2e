import { test as setup } from "@playwright/test";
import { ROLES, keycloakLogin } from "./roles.mjs";

for (const [role, cfg] of Object.entries(ROLES)) {
  setup(`authenticate ${role}`, async ({ page }) => {
    await keycloakLogin(page, cfg);
    await page.context().storageState({ path: cfg.storageState });
  });
}
