// Review workflow for PATCH /api/reservations/:id (Lab 7 refactor): applies the admin's
// decision, appends history, then notifies IT / custodial / security when an approved
// request qualifies (#42, #44, #47).
import type { Firestore } from "firebase-admin/firestore";
import {
  CUSTODIAL_PHASES,
  custodialNotificationDetails,
  shouldNotifyCustodialOnApprove,
} from "@/domain/custodial-notification";
import { itNotificationDetails, shouldNotifyItOnApprove } from "@/domain/it-notification";
import type { EventRequest } from "@/domain/reservation";
import {
  applyReviewDecision,
  isReviewDecision,
  type ReviewDecision,
  type ReviewInput,
} from "@/domain/review-decision";
import {
  securityNotificationDetails,
  shouldNotifySecurityOnApprove,
} from "@/domain/security-notification";
import { getRoomDisplayName } from "@/lib/rooms";
import { getDb } from "./firestore.server";
import { NotificationsApi } from "./notifications.server";
import { ReservationStore } from "./reservation-store.server";
import { COLLECTIONS, toReservationDoc } from "./schema.server";

export type ReviewServiceOptions = {
  /** Actor recorded on the history entry; the HTTP handler passes the signed-in admin. */
  reviewer?: string;
  now?: () => Date;
  notifications?: NotificationsApi;
};

export class ReviewService {
  private readonly db: Firestore;
  private readonly store: ReservationStore;
  private readonly reviewer: string;
  private readonly now: () => Date;
  private readonly notifications: NotificationsApi;

  constructor(
    db: Firestore = getDb(),
    {
      reviewer = "Dean's Office",
      now = () => new Date(),
      notifications,
    }: ReviewServiceOptions = {},
  ) {
    this.db = db;
    this.store = new ReservationStore(db);
    this.reviewer = reviewer;
    this.now = now;
    this.notifications = notifications ?? new NotificationsApi(db, { now });
  }

  /** Approve / request changes / reject: updates status and appends history (#85 shape). */
  async reviewReservation(id: string, input: ReviewInput): Promise<EventRequest> {
    if (!isReviewDecision(input.decision)) {
      throw new TypeError(`Invalid review decision: ${String(input.decision)}`);
    }

    const { doc: existingDoc, reservation: existing } = await this.store.get(id);
    const updated = applyReviewDecision(existing, input, this.reviewer, this.now().toISOString());
    const newEntry = updated.history[updated.history.length - 1];
    const historyId = String(updated.history.length - 1).padStart(4, "0");

    const ref = this.store.ref(id);
    const batch = this.db.batch();
    // Keep requesterId so requester=me still finds the row after a review (#36).
    batch.set(ref, toReservationDoc(updated, existingDoc.requesterId));
    batch.set(ref.collection(COLLECTIONS.history).doc(historyId), newEntry);
    await batch.commit();

    await this.notifyServices(updated, input.decision);
    return updated;
  }

  /** Sends each support-service notification the decision qualifies for. */
  private async notifyServices(updated: EventRequest, decision: ReviewDecision): Promise<void> {
    const roomLabel = getRoomDisplayName(updated.room);

    if (shouldNotifyItOnApprove(updated, decision)) {
      await this.notifications.notify("it", updated, itNotificationDetails(updated, roomLabel));
    }

    if (shouldNotifyCustodialOnApprove(updated, decision)) {
      for (const phase of CUSTODIAL_PHASES) {
        await this.notifications.notify(
          "custodial",
          updated,
          custodialNotificationDetails(updated, phase, roomLabel),
          { variant: phase },
        );
      }
    }

    if (shouldNotifySecurityOnApprove(updated, decision)) {
      await this.notifications.notify(
        "security",
        updated,
        securityNotificationDetails(updated, roomLabel),
      );
    }
  }
}
