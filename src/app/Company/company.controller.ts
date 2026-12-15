import type { Request, Response } from "express";
import type { CompanyService } from "./company.service.js";
import { registerCompanySchema, updateCompanySchema } from "./company.schema.js";
import { Result, ResultCode } from "../../shared/result/result.js";

export class CompanyController {
    constructor(private readonly service: CompanyService) {}

    register = async (req: Request, res: Response) => {
        const parsed = registerCompanySchema.safeParse(req.body);

        if(!parsed.success){
            const r = new Result(true, ResultCode.BadRequest, "Incorrect inputs", parsed.error.issues);
            res.status(r.getStatus()).json(r);
            return;
        }

        const result = await this.service.registerCompany(parsed.data);
        res.status(result.getStatus()).json(result);
    }

    getMine = async (req: Request, res: Response) => {
        const result = await this.service.getMine(req.user!);
        res.status(result.getStatus()).json(result);
    };

    updateMine = async (req: Request, res: Response) => {
        const body = updateCompanySchema.safeParse(req.body);
        if (!body.success) {
            const r = new Result(true, ResultCode.BadRequest, "Incorrect inputs", body.error.issues);
            res.status(r.getStatus()).json(r);
            return;
        }
        const result = await this.service.updateMine(req.user!, body.data);
        res.status(result.getStatus()).json(result);
    };
}