import { createFileRoute } from "@tanstack/react-router";
import { errorResponse, json } from "@/server/api.server";
import { handleReviewPatch } from "@/server/review-http.server";
import { getReservationsApi } from "@/server/reservations.server";

export const Route = createFileRoute("/api/reservations/$id")({
  server: {
    handlers: {
      GET: async ({ params }) => {
        try {
          return json(await getReservationsApi().getReservation(params.id));
        } catch (error) {
          return errorResponse(error);
        }
      },
      PATCH: async ({ request, params }) => handleReviewPatch(request, params.id),
    },
  },
});
