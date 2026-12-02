// Lab 9: the repository hook must fail loudly when no provider is mounted.
import { describe, it } from "vitest";
import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToString } from "react-dom/server";
import { InMemoryReservationRepository } from "./in-memory-reservation-repository";
import {
  ReservationRepositoryContext,
  useReservationRepository,
} from "./reservation-repository-context";

function ShowsRepositoryType() {
  const repository = useReservationRepository();
  return createElement("span", null, repository.constructor.name);
}

describe("useReservationRepository", () => {
  it("returns the repository from the nearest provider", () => {
    const html = renderToString(
      createElement(
        ReservationRepositoryContext.Provider,
        { value: new InMemoryReservationRepository([]) },
        createElement(ShowsRepositoryType),
      ),
    );
    assert.match(html, /InMemoryReservationRepository/);
  });

  it("throws a clear error outside a provider", () => {
    assert.throws(
      () => renderToString(createElement(ShowsRepositoryType)),
      /must be used inside <ReservationRepositoryContext>/,
    );
  });
});
