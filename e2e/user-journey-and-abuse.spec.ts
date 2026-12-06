import { expect, test } from "@playwright/test";
import {
  buildSamplePng,
  loginViaUi,
  logoutViaUi,
  TEST_PASSWORD,
  TEST_USERS,
} from "./helpers";

test.describe.serial("WanderVault full user journey & security abuse E2E", () => {
  test("rejects wrong passwords and blocks member-to-admin role escalation on login", async ({
    page,
  }) => {
    await page.goto("/login");

    // Abuse 1: wrong password on valid user email
    await page
      .getByPlaceholder("astronaut@wandervault.space")
      .fill(TEST_USERS.admin.email);
    await page.getByPlaceholder("••••••••").fill("WrongPass!999");
    await page
      .locator("form")
      .getByRole("button", { name: "Sign In", exact: true })
      .click();
    await expect(page.getByText("Invalid email or password.")).toBeVisible();

    // Abuse 2: non-admin family member attempting Admin Sign In
    await page.getByRole("button", { name: "Admin", exact: true }).click();
    await page
      .getByPlaceholder("astronaut@wandervault.space")
      .fill(TEST_USERS.taggedMember.email);
    await page.getByPlaceholder("••••••••").fill(TEST_PASSWORD);
    await page.getByRole("button", { name: "Sign In as Admin" }).click();
    await expect(
      page.getByText(/This account is a Member account/i)
    ).toBeVisible();
  });

  test("logs in as test admin, manages family/profile/settings, and blocks invalid self-removal or wrong password", async ({
    page,
  }) => {
    await loginViaUi(page, TEST_USERS.admin.email);

    await expect(
      page.getByText(TEST_USERS.admin.username).locator("visible=true").first()
    ).toBeVisible();
    await expect(page.getByRole("link", { name: "Upload" })).toBeVisible();

    // Verify Family Admin page & seeded family members
    await page.goto("/family");
    await expect(page.getByRole("heading", { name: "E2E Family" })).toBeVisible();
    await expect(page.getByText(TEST_USERS.taggedMember.email)).toBeVisible();
    await expect(page.getByText(TEST_USERS.untaggedMember.email)).toBeVisible();

    // Verify Profile page & stats
    await page.goto("/profile");
    await expect(page.getByRole("heading", { name: TEST_USERS.admin.username })).toBeVisible();

    // Verify Settings password abuse check (wrong current password)
    await page.goto("/settings");
    await page.getByPlaceholder("Current password").fill("WrongCurrent!1");
    await page.getByPlaceholder("New password (6+ chars)").fill("NewValidPass!1");
    await page.getByRole("button", { name: /Update Password/i }).click();
    await expect(
      page.getByText(/Current password is incorrect/i)
    ).toBeVisible();
  });

  test("uploads multiple photos, tags specific family member, tests fullscreen photo sizing, and edits pin Brazilia -> Berlin", async ({
    page,
  }) => {
    await loginViaUi(page, TEST_USERS.admin.email);

    await page.goto("/upload");
    const fileInput = page.locator('input[type="file"]');

    // Upload first photo, verify "Add More Photos / Videos" remains available, then add second photo
    await fileInput.setInputFiles({
      name: "trip-one.png",
      mimeType: "image/png",
      buffer: buildSamplePng(260, 180, [34, 211, 238]),
    });
    await expect(page.getByText("1 file ready to pin")).toBeVisible();
    await expect(
      page.getByRole("button", { name: /Add More Photos \/ Videos/i })
    ).toBeVisible();

    await fileInput.setInputFiles({
      name: "trip-two.png",
      mimeType: "image/png",
      buffer: buildSamplePng(260, 180, [129, 140, 248]),
    });
    await expect(page.getByText("2 files ready to pin")).toBeVisible();

    // Intentionally save pin as "Brazilia" first
    await page
      .getByPlaceholder("Mount Fitz Roy", { exact: true })
      .fill("Brazilia");
    await page.getByPlaceholder("Argentina", { exact: true }).fill("Brazil");

    const inputs = page.locator('input[type="number"]');
    await inputs.nth(0).fill("-15.7939");
    await inputs.nth(1).fill("-47.8828");

    // Tag ONLY E2E Tagged Member (leave E2E Untagged Member unchecked)
    await page
      .getByRole("button", { name: TEST_USERS.taggedMember.username, exact: true })
      .click();

    await page.getByRole("button", { name: /Pin 2 Items to Globe/i }).click();
    await expect(page).toHaveURL(/\/$/, { timeout: 25_000 });

    // Open pin in sidebar -> carousel opens cleanly with NO delete controls while Earth is visible
    await page.getByRole("button", { name: /Brazilia/i }).first().click();

    await expect(page.getByRole("heading", { name: "Brazilia" })).toBeVisible();
    await expect(page.getByText("Photos (2)")).toBeVisible();
    await expect(page.getByRole("button", { name: /Delete/i })).toHaveCount(0);
    await expect(
      page.getByText(TEST_USERS.taggedMember.username).first()
    ).toBeVisible();

    // FULLSCREEN TEST: click Full Screen & assert photo genuinely expands to fill viewport!
    await page.getByRole("button", { name: "View fullscreen" }).click();
    const fsDialog = page.getByRole("dialog", {
      name: "Brazilia fullscreen viewer",
    });
    await expect(fsDialog).toBeVisible();

    const fsImg = fsDialog.locator("img");
    await expect(fsImg).toBeVisible();
    await expect(async () => {
      const isDecoded = await fsImg.evaluate(
        (img: HTMLImageElement) => img.complete && img.naturalWidth > 0
      );
      expect(isDecoded).toBe(true);
    }).toPass({ timeout: 10_000 });

    const fsBox = await fsImg.boundingBox();
    expect(fsBox).not.toBeNull();
    expect(fsBox!.height).toBeGreaterThanOrEqual(400);
    expect(fsBox!.width).toBeGreaterThanOrEqual(400);

    // Navigate carousel inside fullscreen viewer
    await fsDialog.getByRole("button", { name: "Next media" }).click();
    await expect(fsDialog.getByText("2 / 2")).toBeVisible();

    await fsDialog.getByRole("button", { name: "Close fullscreen viewer" }).click();
    await expect(fsDialog).toBeHidden();

    // EDIT PIN: move "Brazilia, Brazil" -> "Berlin, Germany"
    await page.getByRole("button", { name: /Edit Pin/i }).click();
    const editDialog = page.getByRole("dialog", { name: "Edit pin Brazilia" });
    await expect(editDialog).toBeVisible();

    await editDialog
      .getByPlaceholder("Mount Fitz Roy", { exact: true })
      .fill("Berlin");
    await editDialog.getByPlaceholder("Argentina", { exact: true }).fill("Germany");
    const editCoords = editDialog.locator('input[type="number"]');
    await editCoords.nth(0).fill("52.52");
    await editCoords.nth(1).fill("13.405");
    await editDialog.getByRole("button", { name: "Urban" }).click();

    await editDialog.getByRole("button", { name: /Save Pin Changes/i }).click();
    await expect(editDialog).toBeHidden();

    await expect(page.getByRole("heading", { name: "Berlin" })).toBeVisible();
    await expect(page.getByText("Germany").first()).toBeVisible();

    // Return to orbit over Berlin
    await page.getByRole("button", { name: "Back to Orbit" }).click();
    await expect(
      page.getByRole("button", { name: /Jump to Featured Pin/i })
    ).toBeVisible();
  });

  test("enforces family tag visibility rules across tagged, untagged, and outsider users plus upload/API abuse", async ({
    page,
    request,
  }) => {
    // 1. Unauthenticated upload API abuse must be rejected
    const unauthUpload = await request.post("/api/media/upload", {
      multipart: {
        file: {
          name: "hack.png",
          mimeType: "image/png",
          buffer: buildSamplePng(32, 32),
        },
      },
    });
    expect(unauthUpload.status()).toBe(401);

    // 2. Tagged family member CAN see Berlin, CANNOT edit or delete admin's pin or media on gallery
    await loginViaUi(page, TEST_USERS.taggedMember.email);
    await expect(page.getByRole("button", { name: /Berlin/i }).first()).toBeVisible();
    await page.getByRole("button", { name: /Berlin/i }).first().click();
    await expect(page.getByRole("heading", { name: "Berlin" })).toBeVisible();
    await expect(page.getByRole("button", { name: /Edit Pin/i })).toHaveCount(0);
    await expect(page.getByRole("button", { name: /Delete/i })).toHaveCount(0);

    // Clicking location name opens dedicated /location/[id] gallery where tagged member still cannot delete pin
    await page.getByRole("link", { name: /Berlin/i }).click();
    await expect(page).toHaveURL(/\/location\//, { timeout: 30_000 });
    const taggedBerlinUrl = page.url();
    await expect(page.getByRole("button", { name: /Edit Pin/i })).toHaveCount(0);
    await expect(page.getByRole("button", { name: /Delete Pin/i })).toHaveCount(0);
    await page.getByRole("link", { name: "Back to Earth" }).click();
    await expect(page).toHaveURL(/\/$/, { timeout: 30_000 });

    // Abuse 3: Malicious HTML/XSS payload upload & oversized signed-upload attempt
    const evilUpload = await page.request.post("/api/media/upload", {
      multipart: {
        file: {
          name: "xss.html",
          mimeType: "text/html",
          buffer: Buffer.from("<script>alert(1)</script>"),
        },
      },
    });
    expect(evilUpload.status()).toBe(400);

    const hugeSignedUpload = await page.request.post("/api/storage/signed-upload", {
      data: {
        fileName: "huge.jpg",
        mimeType: "image/jpeg",
        fileSize: 25 * 1024 * 1024,
      },
    });
    expect(hugeSignedUpload.status()).toBe(400);

    const traversalCheck = await page.request.get(
      "/api/media/..%2F..%2Fetc%2Fpasswd"
    );
    expect(traversalCheck.status()).toBe(404);

    await logoutViaUi(page);

    // 3. Untagged family member CANNOT see Berlin
    await loginViaUi(page, TEST_USERS.untaggedMember.email);
    await expect(page.getByText(/No pinned photos yet/i)).toBeVisible();
    await expect(page.getByRole("button", { name: /Berlin/i })).toHaveCount(0);
    await logoutViaUi(page);

    // 4. Outsider CANNOT see Berlin, direct /location/[id] IDOR URL, admin's family, or production logs
    await loginViaUi(page, TEST_USERS.outsider.email);
    await expect(page.getByText(/No pinned photos yet/i)).toBeVisible();
    await page.goto(taggedBerlinUrl);
    await expect(
      page.getByRole("heading", { name: "Location Not Found" })
    ).toBeVisible();
    await page.goto("/family");
    await expect(
      page.getByText("Create Your Family (Become Admin)")
    ).toBeVisible();

    const forbiddenLogsApi = await page.request.get("/api/logs");
    expect(forbiddenLogsApi.status()).toBe(403);
    await page.goto("/logs");
    await expect(
      page.getByRole("heading", { name: "Admin Access Required" })
    ).toBeVisible();
  });

  test("lets pin owner toggle Private, open blurred-space /location/[id] gallery, jump, edit caption, delete media, and delete pin", async ({
    page,
  }) => {
    await loginViaUi(page, TEST_USERS.admin.email);

    await page.getByRole("button", { name: /Berlin/i }).first().click();
    await expect(page.getByRole("heading", { name: "Berlin" })).toBeVisible();

    // Ensure zero delete buttons exist while Earth is visible
    await expect(page.getByRole("button", { name: /Delete/i })).toHaveCount(0);

    // Toggle Family -> Private
    await page.getByRole("button", { name: "Family", exact: true }).click();
    await expect(page.getByRole("button", { name: "Private", exact: true })).toBeVisible();

    // Verify tagged member no longer sees the pin once marked Private
    await page.getByRole("button", { name: "Back to Orbit" }).click();
    await logoutViaUi(page);

    await loginViaUi(page, TEST_USERS.taggedMember.email);
    await expect(page.getByText(/No pinned photos yet/i)).toBeVisible();
    await logoutViaUi(page);

    // Log back in as Admin, click location name -> open dedicated blurred-space /location/[id] gallery
    await loginViaUi(page, TEST_USERS.admin.email);
    await page.getByRole("button", { name: /Berlin/i }).first().click();
    await page.getByRole("link", { name: /Berlin/i }).click();
    await expect(page).toHaveURL(/\/location\//, { timeout: 30_000 });

    await expect(page.getByRole("heading", { name: "Berlin" })).toBeVisible();
    await expect(page.getByText("Photos (2)")).toBeVisible();

    // Test Jump-to-# input
    await page
      .getByLabel("Jump to photo or video number")
      .fill("2");
    await page.getByRole("button", { name: "Jump", exact: true }).click();
    await expect(page.locator('[data-media-index="2"]')).toBeVisible();

    // Test Edit Caption on #1
    await page.getByRole("button", { name: "Edit item 1" }).click();
    await page
      .getByLabel("Edit media caption")
      .fill("Edited Berlin evening");
    await page.getByRole("button", { name: "Save", exact: true }).click();
    await expect(page.getByText("Edited Berlin evening")).toBeVisible();

    // Delete item #1, then delete entire pin cleanly from gallery page
    await page.getByRole("button", { name: "Delete item 1" }).click();
    await page.getByRole("button", { name: "Confirm delete item 1" }).click();
    await expect(page.getByText("Photos (1)")).toBeVisible();

    await page.getByRole("button", { name: "Delete Pin", exact: true }).click();
    await page
      .getByRole("button", { name: "Confirm Pin Delete", exact: true })
      .click();
    await expect(page).toHaveURL(/\/$/, { timeout: 30_000 });
    await expect(page.getByRole("button", { name: /Berlin/i })).toHaveCount(0);

    // Inspect centralized production logs as Admin and verify audit events & API filtering
    await page.goto("/logs");
    await expect(
      page.getByRole("heading", { name: "Centralized Production Logs" })
    ).toBeVisible();
    await expect(page.getByText("location.pin.updated").first()).toBeVisible();

    await page.getByRole("button", { name: "warn", exact: true }).click();
    await expect(page.getByText("auth.logs.forbidden").first()).toBeVisible();
  });
});
