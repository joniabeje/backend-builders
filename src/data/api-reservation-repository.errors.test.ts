// Lab 9: error paths of ApiReservationRepository's response handling (#57) that the
// main test file does not reach.
import { describe, it } from "vitest";
import assert from "node:assert/strict";
import { ApiReservationRepository } from "./api-reservation-repository";
import {
  ReservationConflictError,
  ReservationNotFoundError,
  ReservationValidationError,
} from "./reservation-repository";

function repositoryReturning(response: () => Response) {
  return new ApiReservationRepository({ fetch: async () => response() });
}

function json(data: unknown, status: number): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

describe("ApiReservationRepository error handling", () => {
  it("returns an empty conflict list when a 409 body has none", async () => {
    const repository = repositoryReturning(() => json({ error: "conflict" }, 409));
    await assert.rejects(
      () => repository.list(),
      (error: unknown) => {
        assert.ok(error instanceof ReservationConflictError);
        assert.deepEqual(error.conflicts, []);
        return true;
      },
    );
  });

  it("uses 'unknown' as the id when a 404 message has no reservation id", async () => {
    const repository = repositoryReturning(() => json({ error: "Not found" }, 404));
    await assert.rejects(
      () => repository.list(),
      (error: unknown) => {
        assert.ok(error instanceof ReservationNotFoundError);
        assert.equal(error.reservationId, "unknown");
        return true;
      },
    );
  });

  it("turns a 400 with only an error message into a TypeError", async () => {
    const repository = repositoryReturning(() =>
      json({ error: 'Query parameter "from" must be YYYY-MM-DD.' }, 400),
    );
    await assert.rejects(
      () => repository.list(),
      (error: unknown) => {
        assert.ok(error instanceof TypeError);
        assert.match(error.message, /must be YYYY-MM-DD/);
        return true;
      },
    );
  });

  it("does not report a 400 with no issues or message as a validation error", async () => {
    const repository = repositoryReturning(() => json({}, 400));
    await assert.rejects(
      () => repository.list(),
      (error: unknown) => {
        assert.ok(!(error instanceof ReservationValidationError));
        assert.equal(error instanceof Error && error.message, "API request failed (HTTP 400).");
        return true;
      },
    );
  });

  it("passes a 403 message through for a non-admin review", async () => {
    const repository = repositoryReturning(() => json({ error: "Admins only." }, 403));
    await assert.rejects(
      () => repository.review("REQ-1001", { decision: "approved", feedback: "" }),
      /Admins only\./,
    );
  });

  it("reports the HTTP status when a 500 has an empty body", async () => {
    const repository = repositoryReturning(() => new Response("", { status: 500 }));
    await assert.rejects(() => repository.listMine(), /API request failed \(HTTP 500\)\./);
  });

  it("rejects a response that is not JSON", async () => {
    const repository = repositoryReturning(
      () => new Response("<html>Bad gateway</html>", { status: 502 }),
    );
    await assert.rejects(() => repository.list(), /API returned non-JSON \(HTTP 502\)\./);
  });

  it("rejects non-JSON even when the status is 200", async () => {
    const repository = repositoryReturning(() => new Response("not json", { status: 200 }));
    await assert.rejects(() => repository.list(), /non-JSON \(HTTP 200\)/);
  });

  it("encodes the reservation id in the review URL", async () => {
    let calledUrl = "";
    const repository = new ApiReservationRepository({
      fetch: async (input) => {
        calledUrl = String(input);
        return json({ id: "REQ/1" }, 200);
      },
    });
    await repository.review("REQ/1", { decision: "approved", feedback: "" });
    assert.equal(calledUrl, "/api/reservations/REQ%2F1");
  });
});
