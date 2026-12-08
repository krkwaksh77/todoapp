import { test as setup } from "@playwright/test";
import { loginViaUI, STORAGE_STATE } from "./fake-github";

setup("log in as alice via fake GitHub", async ({ page }) => {
  await loginViaUI(page, { id: 1001, login: "alice" });
  await page.context().storageState({ path: STORAGE_STATE });
});
