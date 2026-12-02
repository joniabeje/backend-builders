// Room-usage analytics for GET /api/analytics/rooms (#51), split out in the Lab 7 refactor.
import type { Firestore } from "firebase-admin/firestore";
import { aggregateRoomUsage, type RoomUsageReport } from "@/domain/room-usage";
import { getDb } from "./firestore.server";
import { ReservationStore } from "./reservation-store.server";
import { RoomsApi } from "./rooms.server";

export class RoomUsageApi {
  private readonly rooms: RoomsApi;
  private readonly store: ReservationStore;

  constructor(db: Firestore = getDb()) {
    this.rooms = new RoomsApi(db);
    this.store = new ReservationStore(db);
  }

  /**
   * Booking counts and approved hours per room per month, plus status totals,
   * for an inclusive event-date range. Uses the same from/to rules as list.
   */
  async roomUsage(from: string, to: string): Promise<RoomUsageReport> {
    const [rooms, reservations] = await Promise.all([
      this.rooms.listRooms(),
      this.store.list({ from, to }),
    ]);
    return aggregateRoomUsage(
      reservations,
      { from, to },
      rooms.map((room) => room.id),
    );
  }
}

/** Default analytics API bound to the process-wide Firestore client. */
export function getRoomUsageApi(): RoomUsageApi {
  return new RoomUsageApi();
}
