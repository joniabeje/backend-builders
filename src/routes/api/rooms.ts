import { createFileRoute } from "@tanstack/react-router";
import { errorResponse, json } from "@/server/api.server";
import { getRoomsApi } from "@/server/rooms.server";

export const Route = createFileRoute("/api/rooms")({
  server: {
    handlers: {
      GET: async () => {
        try {
          return json(await getRoomsApi().listRooms());
        } catch (error) {
          return errorResponse(error);
        }
      },
    },
  },
});
