import { createHash, randomBytes } from "node:crypto";
import type { InvitationDao } from "./invitation.dao.js";
import { invitationSelect, type AcceptInviteDto, type CreateInvitationDto, type ListInvitationsQuery } from "./invitation.schema.js";
import { Result, ResultCode } from "../../shared/result/result.js";
import bcrypt from "bcryptjs";
import type { AuthUser } from "../../shared/middleware/auth.js";

const INVITE_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const sha256 = (v: string) => createHash("sha256").update(v).digest("hex");

export class InvitationService {
    constructor(private readonly dao: InvitationDao) {}

    async create(inviterId: string, data: CreateInvitationDto) {
        try {
            const companyId = await this.dao.getCompanyId(inviterId);
            if(!companyId) return new Result(true, ResultCode.NotFound, "Company not found");

            if(await this.dao.emailTaken(data.email)){
                return new Result(true, ResultCode.Conflict, "User with this email already exists");
            }
                
            const token = randomBytes(32).toString("hex");
            const invitation = await this.dao.createReplacingPending({
                email: data.email,
                role: data.role,
                token: sha256(token),
                expiresAt: new Date(Date.now() + INVITE_TTL_MS),
                companyId,
                invitedById: inviterId
            });
            return new Result(false, ResultCode.Created, "Invitation created", { ...invitation, token });
        } catch (error) {
            console.error(error);
            return new Result(true, ResultCode.InternalServerError, "Internal Server Error");
        }
    }

    async accept(data: AcceptInviteDto) {
        try {
            const { token, password, ...profile } = data;

            const inv = await this.dao.findByTokenHash(sha256(token));
            if (!inv || inv.status !== "PENDING") {
                return new Result(true, ResultCode.BadRequest, "Invalid or expired invitation");
            }
            if (inv.expiresAt < new Date()) {
                await this.dao.expireOverdue(inv.companyId);
                return new Result(true, ResultCode.BadRequest, "Invalid or expired invitation");
            }

            const passwordHash = await bcrypt.hash(password, 12);
            const user = await this.dao.acceptWithUser(inv, { ...profile, password: passwordHash });

            return new Result(false, ResultCode.Created, "Signup successful", user);
        } catch (error) {
            const e = error as { code?: string; message?: string };
            if(e.code === "P2002") return new Result(true, ResultCode.Conflict, "Email already in use");
            if(e.message === "INVITE_NOT_PENDING"){
                return new Result(true, ResultCode.BadRequest, "Invalid or expired invitation")
            }
            console.error(error);
            return new Result(true, ResultCode.InternalServerError, "Internal Server Error")
        }
    }

    async list(user: AuthUser, q: ListInvitationsQuery) {
        const companyId = await this.dao.getCompanyId(user.id);
        if(!companyId) return new Result(true, ResultCode.NotFound, "Company not found");
        await this.dao.expireOverdue(companyId);

        return this.dao.readMany({
            page: q.page,
            count: q.count,
            where: { companyId, ...(q.status && { status: q.status }) },
            select: invitationSelect,
        });
    }

    async revoke(user: AuthUser, id: string) {
        try {
            const companyId = await this.dao.getCompanyId(user.id);
            const inv = companyId ? await this.dao.findInCompany(id, companyId) : null;
            if (!inv) return new Result(true, ResultCode.NotFound, "Invitation not found");

            if ((await this.dao.revokeIfPending(id)) === 0) {
                return new Result(true, ResultCode.BadRequest, "Only pending invitations can be revoked");
            }
            return new Result(false, ResultCode.Success, "Invitation revoked");
        } catch (error) {
            console.error(error);
            return new Result(true, ResultCode.InternalServerError, "Internal Server Error");
        }
    }
}