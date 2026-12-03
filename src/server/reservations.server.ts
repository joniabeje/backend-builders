// Reservation booking for GET/POST /api/reservations and GET /api/reservations/:id (#55).
// Lab 7 split: rooms, the review workflow and analytics now live in rooms.server.ts,
// review.server.ts and room-usage.server.ts; shared reads are in reservation-store.server.ts.
import type { Firestore } from "firebase-admin/firestore";
import { UNVERIFIED_REQUESTER } from "@/data/in-memory-reservation-repository";
import {
  ReservationConflictError,
  ReservationValidationError,
} from "@/data/reservation-repository";
import type { EventRequest, NewReservation } from "@/domain/reservation";
import {
  missingRequiredFields,
  validateReservation,
  type ValidationIssue,
  type ReservationForm,
  type RoomCapacity,
} from "@/domain/reservation-validation";
import { withRisk } from "@/domain/risk";
import { findConflicts, type BookedSlot } from "@/domain/room-availability";
import { getDb } from "./firestore.server";
import { ReservationStore, type ListReservationsFilter } from "./reservation-store.server";
import { RoomsApi, type RoomRecord } from "./rooms.server";
import {
  COLLECTIONS,
  RESERVATION_COUNTER_ID,
  toReservationDoc,
  type ReservationCounterDoc,
  type ReservationDoc,
} from "./schema.server";

export type { ListReservationsFilter } from "./reservation-store.server";

export type ReservationsApiOptions = {
  /** Display name on new requests until sign-in exists (#14). */
  requester?: string;
  now?: () => Date;
};

const ID_PATTERN = /^REQ-(\d+)$/;

/**
 * Create, list and read reservations. Throws the same domain errors the in-memory
 * repository uses so HTTP handlers can map them to status codes.
 */
export class ReservationsApi {
  private readonly db: Firestore;
  private readonly store: ReservationStore;
  private readonly rooms: RoomsApi;
  private readonly requester: string;
  private readonly now: () => Date;

  constructor(
    db: Firestore = getDb(),
    { requester = UNVERIFIED_REQUESTER, now = () => new Date() }: ReservationsApiOptions = {},
  ) {
    this.db = db;
    this.store = new ReservationStore(db);
    this.rooms = new RoomsApi(db);
    this.requester = requester;
    this.now = now;
  }

  /** See ReservationStore.list for filter and ordering rules. */
  async listReservations(filter: ListReservationsFilter = {}): Promise<EventRequest[]> {
    return this.store.list(filter);
  }

  async getReservation(id: string): Promise<EventRequest> {
    return (await this.store.get(id)).reservation;
  }

  /**
   * Validates the body, rejects double bookings with 409, stores server-computed
   * risk, and never trusts id/status/risk/requester from the client. When `actor`
   * is set (signed-in create), stores `requesterId` so `requester=me` can find it (#36).
   *
   * Conflict check + insert run in one Firestore transaction with a REQ id counter
   * so two parallel creates for the same slot cannot both succeed (#65).
   */
  async createReservation(
    input: NewReservation,
    actor?: { id: string; name: string } | null,
  ): Promise<EventRequest> {
    const rooms = await this.rooms.listRooms();
    const form = toValidationForm(input);
    const validation = validateReservation(form, toRoomCapacities(rooms), []);
    if (!validation.canSubmit) {
      const missing = missingRequiredFields(form);
      // The form disables submit while fields are empty; an API caller gets the names.
      const requiredIssue: ValidationIssue[] = missing.length
        ? [
            {
              code: "required-missing",
              severity: "error",
              message: `Fill in the required fields: ${missing.join(", ")}.`,
            },
          ]
        : [];
      throw new ReservationValidationError([
        ...requiredIssue,
        ...validation.issues.filter((issue) => issue.severity === "error"),
      ]);
    }

    const slot = {
      roomId: input.room,
      date: input.date,
      startTime: input.startTime,
      endTime: input.endTime,
    };
    const counterRef = this.db.collection(COLLECTIONS.counters).doc(RESERVATION_COUNTER_ID);
    const sameSlotQuery = this.store
      .collection()
      .where("room", "==", input.room)
      .where("date", "==", input.date);

    return this.db.runTransaction(async (tx) => {
      const [slotSnap, counterSnap] = await Promise.all([
        tx.get(sameSlotQuery),
        tx.get(counterRef),
      ]);

      const existing = slotSnap.docs.map((doc) =>
        toBookedSlot(doc.id, doc.data() as ReservationDoc),
      );
      const conflicts = findConflicts(slot, existing);
      if (conflicts.length > 0) throw new ReservationConflictError(conflicts);

      const lastNumber = counterSnap.exists
        ? ((counterSnap.data() as ReservationCounterDoc).lastNumber ?? 1000)
        : 1000;
      const nextNumber = lastNumber + 1;
      const reservation = withRisk({
        ...input,
        id: `REQ-${nextNumber}`,
        requester: actor?.name ?? this.requester,
        status: "pending" as const,
        submittedAt: this.now().toISOString().slice(0, 10),
        history: [],
      });

      tx.set(counterRef, { lastNumber: nextNumber } satisfies ReservationCounterDoc);
      tx.set(this.store.ref(reservation.id), toReservationDoc(reservation, actor?.id ?? null));
      return reservation;
    });
  }
}

/** Default API bound to the process-wide Firestore client. */
export function getReservationsApi(): ReservationsApi {
  return new ReservationsApi();
}

export function toValidationForm(input: NewReservation): ReservationForm {
  return {
    title: input.title,
    organization: input.organization,
    advisor: input.advisor,
    advisorEmail: input.advisorEmail,
    advisorApproved: input.advisorApproved,
    purpose: input.purpose,
    date: input.date,
    startTime: input.startTime,
    endTime: input.endTime,
    attendance: String(input.attendance),
    room: input.room,
    hasFood: input.hasFood,
    externalGuests: input.externalGuests,
    itNeeds: input.itNeeds,
    requiredFeatures: [],
  };
}

function toRoomCapacities(rooms: readonly RoomRecord[]): RoomCapacity[] {
  return rooms.map((room) => ({
    id: room.id,
    name: room.name,
    capacity: room.capacity,
    features: room.features,
  }));
}

/** "REQ-<n>", one above the highest numbered id already stored. Used by seed / tests. */
export function nextReservationId(existing: readonly Pick<EventRequest, "id">[]): string {
  return `REQ-${highestReservationNumber(existing) + 1}`;
}

/** Highest REQ-<n> among ids, or 1000 when none exist (matches the create counter). */
export function highestReservationNumber(existing: readonly Pick<EventRequest, "id">[]): number {
  let highest = 1000;
  for (const reservation of existing) {
    const match = ID_PATTERN.exec(reservation.id);
    if (match) highest = Math.max(highest, Number(match[1]));
  }
  return highest;
}

function toBookedSlot(id: string, doc: ReservationDoc): BookedSlot {
  return {
    id,
    room: doc.room,
    date: doc.date,
    startTime: doc.startTime,
    endTime: doc.endTime,
    status: doc.status,
  };
}
