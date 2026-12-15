import bcrypt from "bcryptjs";
import type { CompanyDao } from "./company.dao.js";
import type { RegisterCompanyDto, UpdateCompanyDto } from "./company.schema.js";
import { Result, ResultCode } from "../../shared/result/result.js";
import type { AuthUser } from "../../shared/middleware/auth.js";

export class CompanyService {
    constructor(private readonly dao: CompanyDao) {}

    async registerCompany(data: RegisterCompanyDto) {
        try {
            const { companyName, password, fullName, email } = data;
            const passwordHash = await bcrypt.hash(password, 12);

            const result = await this.dao.createWithAdmin(companyName, { fullName, email, passwordHash });
            return new Result(false, ResultCode.Created, "Company registered", result);
        } catch (error) {
            if ((error as { code?: string }).code === "P2002") {
                return new Result(true, ResultCode.Conflict, "Email already in use");
            }
            console.error(error);
            return new Result(true, ResultCode.InternalServerError, "Internal Server Error");
        }
    }

    async getMine(user: AuthUser) {
        try {
            const companyId = await this.dao.getCompanyId(user.id);
            const company = companyId ? await this.dao.findProfile(companyId) : null;
            if (!company) return new Result(true, ResultCode.NotFound, "Company not found");
            return new Result(false, ResultCode.Success, "Success in read", company);
        } catch (error) {
            console.error(error);
            return new Result(true, ResultCode.InternalServerError, "Internal Server Error");
        }
    }

    async updateMine(user: AuthUser, data: UpdateCompanyDto) {
        try {
            const companyId = await this.dao.getCompanyId(user.id);
            if (!companyId) return new Result(true, ResultCode.NotFound, "Company not found");
            const company = await this.dao.updateCompany(companyId, data);
            return new Result(false, ResultCode.Success, "Company updated", company);
        } catch (error) {
            console.error(error);
            return new Result(true, ResultCode.InternalServerError, "Internal Server Error");
        }
    }
}