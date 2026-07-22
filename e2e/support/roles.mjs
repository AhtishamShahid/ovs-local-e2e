export const ROLES = {
  superuser: {
    username: "admin@ovs.local",
    password: "Admin@12345",
    storageState: "support/.auth/superuser.json",
  },
  regular: {
    username: "user@ovs.local",
    password: "Test@12345",
    storageState: "support/.auth/regular.json",
  },
};

// Perform the real Keycloak browser login and land back on OVS.
export async function keycloakLogin(page, { username, password }) {
  await page.goto("/auth/login/keycloak/");
  await page.fill("#username", username);
  await page.fill("#password", password);
  await page.click("#kc-login");
  await page.waitForURL(/ovs\.odl\.local/);
}
