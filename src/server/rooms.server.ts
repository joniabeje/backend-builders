// Room catalog reads for GET /api/rooms and for validation on create (Lab 7 refactor).
import type { Firestore } from "firebase-admin/firestore";
import { getDb } from "./firestore.server";
import { COLLECTIONS, type RoomDoc } from "./schema.server";

export type RoomRecord = RoomDoc & { id: string };

export class RoomsApi {
  private readonly db: Firestore;

  constructor(db: Firestore = getDb()) {
    this.db = db;
  }

  /** Every room, sorted by name. */
  async listRooms(): Promise<RoomRecord[]> {
    const snapshot = await this.db.collection(COLLECTIONS.rooms).get();
    return snapshot.docs
      .map((doc) => ({ id: doc.id, ...(doc.data() as RoomDoc) }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }
}

/** Default rooms API bound to the process-wide Firestore client. */
export function getRoomsApi(): RoomsApi {
  return new RoomsApi();
}
