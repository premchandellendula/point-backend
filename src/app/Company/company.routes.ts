import { Router } from "express";
import type { CompanyController } from "./company.controller.js";
import { requireRole } from "../../shared/middleware/auth.js";

export function createCompanyRouter(controller: CompanyController): Router {
    const router = Router();
    router.post("/", controller.register);
    router.get("/me", requireRole("ADMIN", "EMPLOYEE", "PROJECT_OWNER"), controller.getMine);
    router.patch("/me", requireRole("ADMIN"), controller.updateMine);

    return router;
}