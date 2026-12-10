import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const rpcMock = vi.fn();

vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({
    rpc: rpcMock,
  }),
}));

import {
  buildAuditDiff,
  formatActorLabel,
  logAudit,
  sanitizeAuditMetadata,
} from "@/lib/audit";

describe("audit helpers", () => {
  beforeEach(() => {
    rpcMock.mockReset();
    vi.restoreAllMocks();
  });

  it("redacts sensitive keys recursively inside metadata", () => {
    const cleaned = sanitizeAuditMetadata({
      eventId: "ev-1",
      password: "super-secret-password",
      tokens: "secret-list",
      nested: {
        access_token: "abc",
        api_key: "key-123",
        safeField: "ok",
      },
      items: [{ refresh_token: "xyz", label: "keep" }],
    }) as Record<string, unknown>;

    expect(cleaned.eventId).toBe("ev-1");
    expect(cleaned.password).toBe("[REDACTED]");
    expect(cleaned.tokens).toBe("[REDACTED]");
    expect((cleaned.nested as Record<string, unknown>).access_token).toBe("[REDACTED]");
    expect((cleaned.nested as Record<string, unknown>).api_key).toBe("[REDACTED]");
    expect((cleaned.nested as Record<string, unknown>).safeField).toBe("ok");
    expect(
      ((cleaned.items as Array<Record<string, unknown>>)[0]).refresh_token
    ).toBe("[REDACTED]");
    expect(((cleaned.items as Array<Record<string, unknown>>)[0]).label).toBe("keep");
  });

  it("formats actor snapshot labels cleanly", () => {
    expect(formatActorLabel(null)).toBe("System");
    expect(
      formatActorLabel({
        full_name: "Utkarsh Raj",
        email: "utkarsh@example.com",
        qid: "25030179",
      })
    ).toBe("Utkarsh Raj <utkarsh@example.com> QID:25030179");
    expect(formatActorLabel({ label: "Brevo Webhook" })).toBe("Brevo Webhook");
  });

  it("computes diffs across changed keys only", () => {
    const diff = buildAuditDiff(
      { title: "Old Event", max_capacity: 50, unchanged: true },
      { title: "New Event", max_capacity: 75, unchanged: true }
    );
    expect(diff.before).toEqual({ title: "Old Event", max_capacity: 50 });
    expect(diff.after).toEqual({ title: "New Event", max_capacity: 75 });
  });

  it("writes sanitized payload to log_audit RPC and never throws on DB errors", async () => {
    const errSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    rpcMock.mockResolvedValueOnce({ error: { message: "db unavailable" } });

    await expect(
      logAudit({
        actor: { id: "user-1", full_name: "Admin", email: "admin@pahal.org" },
        action: "settings.update",
        entityType: "site_config",
        entityId: "global",
        summary: "Updated settings",
        metadata: { secret: "dont-leak", ok: 42 },
      })
    ).resolves.toBeUndefined();

    expect(rpcMock).toHaveBeenCalledWith("log_audit", {
      p_actor_id: "user-1",
      p_actor_label: "Admin <admin@pahal.org>",
      p_action: "settings.update",
      p_entity_type: "site_config",
      p_entity_id: "global",
      p_summary: "Updated settings",
      p_metadata: { secret: "[REDACTED]", ok: 42 },
      p_ip: null,
    });
    expect(errSpy).toHaveBeenCalled();

    rpcMock.mockRejectedValueOnce(new Error("network crash"));
    await expect(
      logAudit({
        action: "event.create",
        entityType: "event",
        summary: "Created event",
      })
    ).resolves.toBeUndefined();
  });
});
