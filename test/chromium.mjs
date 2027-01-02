import { chromium } from "playwright-core";

export function launchChromium() {
  const executablePath = process.env.CHROMIUM_PATH || process.env.BROWSER_PATH;
  return chromium.launch(executablePath ? { executablePath } : { channel: "msedge" });
}

// The formatting bar appears only when a text range is selected.
export async function selectNote(page) {
  const editor = page.locator(".note .ProseMirror");
  await editor.focus();
  await page.keyboard.press("Control+a");
  await page.locator(".note .ol-toolbar").waitFor({ timeout: 4000 });
}

// Start board tests the same way a new user opens the sample workspace.
export async function openSampleBoard(page, url = new URL("../dist/index.html", import.meta.url).href) {
  await page.goto(url);
  await page.getByRole("button", { name: "Usar exemplos", exact: true }).press("Enter");
}
