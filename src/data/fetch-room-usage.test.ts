// Lab 9: tests for the admin analytics loader (#52). fetch is stubbed.
import { afterEach, describe, it, vi } from "vitest";
import assert from "node:assert/strict";
import { AuthClientError } from "./auth-client";
import { fetchRoomUsage } from "./fetch-room-usage";
import { ROOMS } from "@/lib/rooms";

function jsonResponse(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("fetchRoomUsage", () => {
  it("calls GET /api/analytics/rooms with the date range and returns the report", async () => {
    vi.stubEnv("VITE_USE_MOCKS", "false");
    const report = {
      from: "2026-09-01",
      to: "2026-09-30",
      byStatus: { pending: 1, approved: 2, "needs-changes": 0, rejected: 0 },
      rooms: [],
    };
    const fetchMock = vi.fn(async () => jsonResponse(report));
    vi.stubGlobal("fetch", fetchMock);

    const result = await fetchRoomUsage("2026-09-01", "2026-09-30");

    assert.deepEqual(result, report);
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    assert.equal(url, "/api/analytics/rooms?from=2026-09-01&to=2026-09-30");
    assert.equal(init.credentials, "include");
  });

  it("throws the server's message for a 403 (non-admin)", async () => {
    vi.stubEnv("VITE_USE_MOCKS", "false");
    vi.stubGlobal("fetch", async () => jsonResponse({ error: "Admins only." }, 403));

    await assert.rejects(
      () => fetchRoomUsage("2026-09-01", "2026-09-30"),
      (error: unknown) => {
        assert.ok(error instanceof AuthClientError);
        assert.equal(error.status, 403);
        assert.equal(error.message, "Admins only.");
        return true;
      },
    );
  });

  it("uses a generic message when the error body is not JSON", async () => {
    vi.stubEnv("VITE_USE_MOCKS", "false");
    vi.stubGlobal("fetch", async () => new Response("oops", { status: 500 }));

    await assert.rejects(
      () => fetchRoomUsage("2026-09-01", "2026-09-30"),
      (error: unknown) => {
        assert.ok(error instanceof AuthClientError);
        assert.equal(error.status, 500);
        assert.equal(error.message, "Could not load room usage.");
        return true;
      },
    );
  });

  it("aggregates the in-memory seed under VITE_USE_MOCKS without calling fetch", async () => {
    vi.stubEnv("VITE_USE_MOCKS", "true");
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    const report = await fetchRoomUsage("2000-01-01", "2100-12-31");

    assert.equal(fetchMock.mock.calls.length, 0);
    assert.equal(report.from, "2000-01-01");
    assert.equal(report.to, "2100-12-31");
    // Every catalog room appears in the report, even with zero bookings.
    const roomIds = new Set(report.rooms.map((row) => row.roomId));
    for (const room of ROOMS) assert.ok(roomIds.has(room.id), `missing ${room.id}`);
    const total = Object.values(report.byStatus).reduce((sum, n) => sum + n, 0);
    assert.ok(total > 0, "seed requests in range should be counted");
  });
});
