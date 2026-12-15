import { Router } from "express";
import type { InvitationController } from "./invitation.controller.js";
import { requireRole } from "../../shared/middleware/auth.js";

export function createInvitationRouter(controller: InvitationController): Router {
    const router = Router();

    router.post("/", requireRole("ADMIN"), controller.create);
    router.post("/accept", controller.accept);
    router.get("/", requireRole("ADMIN"), controller.list);
    router.delete("/:id", requireRole("ADMIN"), controller.revoke);

    return router;
}