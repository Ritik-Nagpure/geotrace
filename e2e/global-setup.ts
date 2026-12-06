import { rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";

export default async function globalSetup() {
  const storePath =
    process.env.E2E_STATE_FILE ||
    path.join(os.tmpdir(), "wandervault-e2e-store.json");
  rmSync(storePath, { force: true });
}
