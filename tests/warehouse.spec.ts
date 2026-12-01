/// <reference types="node" />

import { test, expect } from "@playwright/test";
import type { Page } from "@playwright/test";

type Role = "ADMIN" | "AUDITOR" | "TECHNICIAN";

const baseUrl = (
  process.env.API_BASE_URL || "http://127.0.0.1:8000"
).replace(/\/+$/, "");

const API_URL = baseUrl.endsWith("/api")
  ? baseUrl
  : `${baseUrl}/api`;

// Read credentials from the environment, not hardcoded passwords.
function credentials(role: Role) {
  const username = process.env[`EVAL_${role}_USERNAME`];
  const password = process.env[`EVAL_${role}_PASSWORD`];

  if (!username || !password) {
    throw new Error(`Missing evaluation credentials for ${role}`);
  }

  return { username, password };
}

async function login(page: Page, role: Role) {
  const { username, password } = credentials(role);

  await page.goto(
  process.env.UI_BASE_URL ||
  process.env.BASE_URL ||
  "http://localhost:5173"
    );
  await page.getByLabel("Username", { exact: true }).fill(username);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();

  await expect(
    page.getByRole("heading", { name: "Warehouse overview" })
  ).toBeVisible();

  await expect(
    page.getByRole("button", { name: "A1 transfer", exact: true })
  ).toBeVisible();
}

// Verify the running backend is reachable before executing tests.
test.beforeAll(async ({ request }) => {
  const response = await request.get(`${API_URL}/health/`);
  expect(response.ok()).toBeTruthy();
});

test("Admin can view warehouse, dashboard and user accounts", async ({
  page,
}) => {
  await login(page, "ADMIN");

  await expect(
    page.getByRole("heading", { name: "Shuttle status" })
  ).toBeVisible();

  await page.getByRole("button", {
    name: "Dashboard",
    exact: true,
  }).click();

  await expect(
    page.getByRole("heading", { name: "Occupancy dashboard" })
  ).toBeVisible();

  await expect(
    page.getByRole("heading", {
      name: "Storage occupancy — last 7 days",
    })
  ).toBeVisible();

  await page.getByRole("button", {
    name: "User management",
    exact: true,
  }).click();

  await expect(
    page.getByRole("heading", { name: "Existing accounts" })
  ).toBeVisible();

  await expect(
    page.getByRole("cell", {
      name: credentials("AUDITOR").username,
      exact: true,
    })
  ).toBeVisible();
});

test("Auditor has read-only warehouse access", async ({ page }) => {
  await login(page, "AUDITOR");

  await expect(
    page.getByRole("button", { name: "Load pallet" })
  ).toHaveCount(0);

  await expect(
    page.getByRole("button", { name: "User management" })
  ).toHaveCount(0);

  const occupied = page.locator("button.location.occupied").first();

  await expect(occupied).toBeVisible();
  await occupied.click();

  await expect(page.getByRole("dialog")).toBeVisible();

  await expect(
    page.getByRole("button", { name: "Unload pallet" })
  ).toHaveCount(0);

  await page.getByRole("button", { name: "Close dialog" }).click();

  await page.getByRole("button", {
    name: "Dashboard",
    exact: true,
  }).click();

  await expect(
    page.getByRole("heading", { name: "Occupancy dashboard" })
  ).toBeVisible();
});

test("Technician can load and unload with cross-session refresh", async ({
  page,
  browser,
}) => {
  await login(page, "TECHNICIAN");

  await expect(
    page.getByRole("button", { name: "Dashboard", exact: true })
  ).toHaveCount(0);

  await expect(
    page.getByRole("button", { name: "User management" })
  ).toHaveCount(0);

  // Select a currently free location rather than assuming C3 is empty.
  const freeLocation = page.locator("button.location.free").first();

  await expect(freeLocation).toBeVisible();

  const code = (
    await freeLocation.getAttribute("aria-label")
  )!.split(" ")[0];

  // Unique identifiers allow the test to run repeatedly.
  const suffix = Date.now();
  const palletNumber = `TEST-${suffix}`;

  // A separate browser context represents another user's session.
  const auditorContext = await browser.newContext();
  const auditorPage = await auditorContext.newPage();

  try {
    await login(auditorPage, "AUDITOR");

    await expect(
      auditorPage.getByRole("button", {
        name: `${code} free`,
        exact: true,
      })
    ).toBeVisible();

    await freeLocation.click();

    const dialog = page.getByRole("dialog");

    await dialog.getByLabel("Pallet number").fill(palletNumber);
    await dialog.getByLabel("Barcode").fill(`BC-${suffix}`);
    await dialog.getByLabel("Product name").fill("Test product");
    await dialog.getByLabel("Quantity").fill("10");
    await dialog.getByLabel("Destination").selectOption(code);

    await dialog.getByRole("button", {
      name: "Confirm load",
    }).click();

    await expect(
      page.getByRole("button", {
        name: `${code} occupied`,
        exact: true,
      })
    ).toBeVisible();

    // Changes should appear in another session within five seconds.
    await expect(
      auditorPage.getByRole("button", {
        name: `${code} occupied`,
        exact: true,
      })
    ).toBeVisible({ timeout: 5000 });

    await page.getByRole("button", {
      name: `${code} occupied`,
      exact: true,
    }).click();

    await expect(
      page.getByRole("dialog").getByText(palletNumber, {
        exact: true,
      })
    ).toBeVisible();

    await page.getByRole("button", {
      name: "Unload pallet",
      exact: true,
    }).click();

    await page.getByRole("button", {
      name: "Confirm unload",
      exact: true,
    }).click();

    await expect(
      page.getByRole("button", {
        name: `${code} free`,
        exact: true,
      })
    ).toBeVisible();

    await expect(
      auditorPage.getByRole("button", {
        name: `${code} free`,
        exact: true,
      })
    ).toBeVisible({ timeout: 5000 });

  } finally {
    await auditorContext.close();
  }
});