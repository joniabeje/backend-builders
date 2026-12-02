// Lab 9: tests for the room catalog helpers.
import { describe, it } from "vitest";
import assert from "node:assert/strict";
import { getRoomById, getRoomDisplayName, ROOM_FEATURES, ROOMS } from "./rooms";

describe("getRoomById", () => {
  it("returns the room for a known id, ignoring surrounding spaces", () => {
    assert.equal(getRoomById("  seminar-201 ").name, "Seminar Room 201");
  });

  it("throws for a blank id", () => {
    assert.throws(() => getRoomById("   "), /Room id is required/);
  });

  it("throws for an unknown id", () => {
    assert.throws(() => getRoomById("ghost-room"), /Unknown room id: ghost-room/);
  });
});

describe("getRoomDisplayName", () => {
  it("returns the room name for a known id", () => {
    assert.equal(getRoomDisplayName("lkd-aud"), "Downing Hall Auditorium");
  });

  it("labels an unknown id instead of throwing", () => {
    assert.equal(getRoomDisplayName("ghost-room"), "Unknown room (ghost-room)");
  });

  it("labels a blank id as unassigned", () => {
    assert.equal(getRoomDisplayName(""), "Unassigned room");
  });
});

describe("room catalog", () => {
  it("has unique ids", () => {
    assert.equal(new Set(ROOMS.map((room) => room.id)).size, ROOMS.length);
  });

  it("lists every feature once, sorted", () => {
    const all = new Set(ROOMS.flatMap((room) => room.features));
    assert.equal(ROOM_FEATURES.length, all.size);
    assert.deepEqual(
      [...ROOM_FEATURES],
      [...ROOM_FEATURES].sort((a, b) => a.localeCompare(b)),
    );
  });
});
