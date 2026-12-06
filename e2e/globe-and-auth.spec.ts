import { expect, test } from "@playwright/test";

test.describe("WanderVault E2E flows", () => {
  test("renders 3D globe showcase pins when logged out and supports zoom controls", async ({
    page,
  }) => {
    await page.goto("/");

    await expect(
      page.getByRole("heading", { name: "WanderVault", exact: true })
    ).toBeVisible();
    await expect(page.getByText("Random Earth Previews")).toBeVisible();
    await expect(page.getByText(/\b[5-8] pins\b/)).toBeVisible();

    const globeSvg = page.getByRole("img", {
      name: "Interactive Cloud-Free Earth",
    });
    await expect(globeSvg).toBeVisible();

    // Zoom controls update zoom indicator and reset cleanly
    await expect(page.getByText("100%")).toBeVisible();
    await page.getByRole("button", { name: "Zoom in" }).click();
    await expect(page.getByText("125%")).toBeVisible();

    await page.getByRole("button", { name: "Reset Earth zoom" }).click();
    await expect(page.getByText("100%")).toBeVisible();
  });

  test("allows clicking a visible showcase pin on Earth and returning to orbit", async ({
    page,
  }) => {
    await page.goto("/");

    const clickablePins = page.locator(
      'svg[aria-label="Interactive Cloud-Free Earth"] g[data-visible="true"]'
    );

    // Wait until Earth texture expansion reveals front-hemisphere showcase pins
    await expect(async () => {
      const totalPins = await page
        .locator('svg[aria-label="Interactive Cloud-Free Earth"] g.cursor-pointer')
        .count();
      expect(totalPins).toBeGreaterThanOrEqual(5);
      expect(await clickablePins.count()).toBeGreaterThan(0);
    }).toPass({ timeout: 25_000 });

    await clickablePins.first().dispatchEvent("click");

    await expect(
      page.getByText(/Sign in to view & pin family memories/i)
    ).toBeVisible();

    await page.getByRole("button", { name: "Orbit", exact: true }).click();
    await expect(
      page.getByText(/Sign in to view & pin family memories/i)
    ).toBeHidden();
  });

  test("protects authenticated routes by redirecting guests to login", async ({
    page,
  }) => {
    for (const protectedRoute of [
      "/upload",
      "/profile",
      "/settings",
      "/family",
      "/logs",
      "/location/10000000-0000-4000-8000-000000000001",
    ]) {
      await page.goto(protectedRoute);
      await expect(page).toHaveURL(/\/login/);
    }
  });

  test("supports login and family admin signup validation flows", async ({
    page,
  }) => {
    await page.goto("/login");

    await page.getByRole("button", { name: "Admin", exact: true }).click();
    await page
      .getByRole("button", { name: "New Family Admin", exact: true })
      .click();
    await expect(page.getByPlaceholder("Nagpure Family")).toBeVisible();

    // Short password triggers clear client validation error without submitting
    await page.getByPlaceholder("Nagpure Family").fill("Test Family");
    await page.getByPlaceholder("nova_traveler").fill("AdminUser");
    await page
      .getByPlaceholder("astronaut@wandervault.space")
      .fill("admin@test.com");
    await page.getByPlaceholder("••••••••").fill("123");
    await page.getByRole("button", { name: /Create Family & Sign In/i }).click();

    await expect(
      page.getByText(/Password must be at least 6 characters/i)
    ).toBeVisible();

    await page.goto("/signup");
    await expect(
      page.getByRole("button", { name: /Create Account/i })
    ).toBeVisible();
  });

  test("enforces geocode API parameter validation", async ({ request }) => {
    const res = await request.get("/api/geocode");
    expect(res.status()).toBe(400);
    const body = (await res.json()) as { error?: string };
    expect(body.error).toContain("Provide either 'q' or 'lat' and 'lon'");
  });
});
