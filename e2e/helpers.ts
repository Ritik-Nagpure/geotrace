import { deflateSync } from "node:zlib";
import { expect, type Page } from "@playwright/test";

export const TEST_PASSWORD = "TestPass!123";
export const TEST_USERS = {
  admin: {
    email: "e2e-admin@wandervault.test",
    username: "E2E Admin",
  },
  taggedMember: {
    email: "e2e-member@wandervault.test",
    username: "E2E Tagged Member",
  },
  untaggedMember: {
    email: "e2e-untagged@wandervault.test",
    username: "E2E Untagged Member",
  },
  outsider: {
    email: "e2e-outsider@wandervault.test",
    username: "E2E Outsider",
  },
};

function crc32(buf: Buffer): number {
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    crc ^= buf[i];
    for (let j = 0; j < 8; j++) {
      crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function makeChunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, "ascii");
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

/**
 * Generates a real valid RGB PNG image in memory for upload and fullscreen tests.
 */
export function buildSamplePng(
  width = 240,
  height = 180,
  tint: [number, number, number] = [34, 211, 238]
): Buffer {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // RGB color type
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = 1 + width * 3;
  const raw = Buffer.alloc(stride * height);
  for (let y = 0; y < height; y++) {
    const row = y * stride;
    raw[row] = 0;
    for (let x = 0; x < width; x++) {
      const px = row + 1 + x * 3;
      raw[px] = Math.min(255, Math.round((tint[0] * (x + 20)) / width));
      raw[px + 1] = Math.min(255, Math.round((tint[1] * (y + 30)) / height));
      raw[px + 2] = tint[2];
    }
  }

  const idat = deflateSync(raw);
  return Buffer.concat([
    signature,
    makeChunk("IHDR", ihdr),
    makeChunk("IDAT", idat),
    makeChunk("IEND", Buffer.alloc(0)),
  ]);
}

export async function loginViaUi(
  page: Page,
  email: string,
  password = TEST_PASSWORD
) {
  await page.goto("/login");
  await page.getByPlaceholder("astronaut@wandervault.space").fill(email);
  await page.getByPlaceholder("••••••••").fill(password);
  await page
    .locator("form")
    .getByRole("button", { name: "Sign In", exact: true })
    .click();
  await expect(page).toHaveURL(/\/$/);
}

export async function logoutViaUi(page: Page) {
  await page.locator('button[title="Sign out"]:visible').first().click();
  await expect(page.getByText("Location Explorer Locked")).toBeVisible();
}
