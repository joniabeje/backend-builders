// Shared Firestore reads for reservations (Lab 7 refactor). Every server module that needs
// a reservation with its history goes through here, so the document shape and the
// history subcollection are read in exactly one place.
import type { Firestore, Query } from "firebase-admin/firestore";
import { ReservationNotFoundError } from "@/data/reservation-repository";
import type { EventRequest } from "@/domain/reservation";
import {
  COLLECTIONS,
  fromReservationDoc,
  type HistoryDoc,
  type ReservationDoc,
} from "./schema.server";

/** Filters for `list` (#36 requester, #50 event-date range). */
export type ListReservationsFilter = {
  requesterId?: string;
  /** Inclusive event-date lower bound (`YYYY-MM-DD`). */
  from?: string;
  /** Inclusive event-date upper bound (`YYYY-MM-DD`). */
  to?: string;
};

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

function requireIsoDate(value: string, name: "from" | "to"): string {
  if (!ISO_DATE.test(value)) {
    throw new TypeError(`Query parameter "${name}" must be YYYY-MM-DD.`);
  }
  return value;
}

/** A stored reservation: the raw document plus the hydrated domain object. */
export type StoredReservation = { doc: ReservationDoc; reservation: EventRequest };

export class ReservationStore {
  private readonly db: Firestore;

  constructor(db: Firestore) {
    this.db = db;
  }

  collection() {
    return this.db.collection(COLLECTIONS.reservations);
  }

  ref(id: string) {
    return this.collection().doc(id);
  }

  /** Reads one reservation and its history, or throws ReservationNotFoundError. */
  async get(id: string): Promise<StoredReservation> {
    const snapshot = await this.ref(id).get();
    if (!snapshot.exists) throw new ReservationNotFoundError(id);
    const doc = snapshot.data() as ReservationDoc;
    return { doc, reservation: await this.hydrate(id, doc) };
  }

  /**
   * All reservations (every status — nothing is hard-deleted), optionally scoped
   * by `requesterId` (#36) and/or inclusive event-date `from`/`to` (#50). Newest
   * `submittedAt` first unless a date range is used (then newest event `date` first).
   * The requesterId filter uses the composite index in firestore.indexes.json.
   */
  async list(filter: ListReservationsFilter = {}): Promise<EventRequest[]> {
    const from = filter.from !== undefined ? requireIsoDate(filter.from, "from") : undefined;
    const to = filter.to !== undefined ? requireIsoDate(filter.to, "to") : undefined;
    if (from && to && from > to) {
      throw new TypeError('Query parameter "from" must be on or before "to".');
    }

    const collection = this.collection();
    let snapshot;
    if (filter.requesterId) {
      snapshot = await collection
        .where("requesterId", "==", filter.requesterId)
        .orderBy("submittedAt", "desc")
        .get();
    } else if (from || to) {
      let query: Query = collection;
      if (from) query = query.where("date", ">=", from);
      if (to) query = query.where("date", "<=", to);
      snapshot = await query.orderBy("date", "desc").get();
    } else {
      snapshot = await collection.get();
    }

    let reservations = await Promise.all(
      snapshot.docs.map((doc) => this.hydrate(doc.id, doc.data() as ReservationDoc)),
    );
    if (filter.requesterId && (from || to)) {
      reservations = reservations.filter((row) => {
        if (from && row.date < from) return false;
        if (to && row.date > to) return false;
        return true;
      });
    }
    if (filter.requesterId || from || to) return reservations;
    return reservations.sort((a, b) => b.submittedAt.localeCompare(a.submittedAt));
  }

  private async hydrate(id: string, doc: ReservationDoc): Promise<EventRequest> {
    const history = await this.ref(id).collection(COLLECTIONS.history).get();
    const entries = history.docs.map((entry) => entry.data() as HistoryDoc);
    return fromReservationDoc(id, doc, entries);
  }
}
