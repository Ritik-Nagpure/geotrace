import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  buildStructuredLogPayload,
  redactSensitiveMeta,
  shouldEmitLog,
} from "../src/lib/log-format";

describe("centralized logging & redaction", () => {
  it("redacts passwords, tokens, secrets, cookies, and nested sensitive keys", () => {
    const meta = redactSensitiveMeta({
      email: "user@example.com",
      password: "super-secret-password",
      nested: {
        accessToken: "jwt-123",
        apiKey: "key-456",
        safeField: "ok",
      },
      dataBase64: "very-long-raw-bytes",
    });

    assert.ok(meta);
    assert.equal(meta.email, "user@example.com");
    assert.equal(meta.password, "[REDACTED]");
    assert.equal(meta.dataBase64, "[REDACTED]");
    const nested = meta.nested as Record<string, unknown>;
    assert.equal(nested.accessToken, "[REDACTED]");
    assert.equal(nested.apiKey, "[REDACTED]");
    assert.equal(nested.safeField, "ok");
  });

  it("serializes errors cleanly and truncates long strings", () => {
    const err = new Error("DB connection refused");
    const longText = "x".repeat(600);
    const meta = redactSensitiveMeta({ detail: longText }, err);

    assert.ok(meta);
    const serializedErr = meta.error as Record<string, unknown>;
    assert.equal(serializedErr.name, "Error");
    assert.equal(serializedErr.message, "DB connection refused");
    assert.ok(String(meta.detail).length <= 501);
  });

  it("enforces configured log level thresholds and formats structured payload", () => {
    assert.equal(shouldEmitLog("debug", "info"), false);
    assert.equal(shouldEmitLog("info", "info"), true);
    assert.equal(shouldEmitLog("warn", "error"), false);
    assert.equal(shouldEmitLog("error", "error"), true);

    const payload = buildStructuredLogPayload({
      level: "warn",
      event: "auth.failed",
      message: "Invalid login attempt",
      requestId: "req-123",
      userId: "user-1",
      route: "POST /api/auth/email",
      durationMs: 42.349,
      meta: { password: "secret", mode: "login" },
    });

    assert.equal(payload.service, "wandervault");
    assert.equal(payload.level, "warn");
    assert.equal(payload.event, "auth.failed");
    assert.equal(payload.durationMs, 42.35);
    assert.equal(payload.meta?.password, "[REDACTED]");
    assert.equal(payload.meta?.mode, "login");
  });
});
