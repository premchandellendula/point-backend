import z from "zod";
import { InvitationStatus } from "../../generated/prisma/enums.js";
import type { Prisma } from "../../generated/prisma/client.js";

export const createInvitationSchema = z.object({
    email: z.string().trim().toLowerCase().pipe(z.email()),
    role: z.enum(["ADMIN", "EMPLOYEE"])
}).strict();

export const acceptInviteSchema = z.object({
    token: z.string().trim().min(20).max(200),
    fullName: z.string().trim().min(3).max(100),
    password: z.string().min(8).max(64),
    avatarUrl: z.url().optional(),
    jobTitle: z.string().trim().max(100).optional()
}).strict();

export const listInvitationsQuerySchema = z.object({
    page: z.coerce.number().int().min(1).default(1),
    count: z.coerce.number().int().min(1).max(100).default(20),
    status: z.enum(InvitationStatus).optional()
});

export const idParam = z.uuid();

export const invitationSelect = {
    id: true,
    email: true,
    role: true,
    status: true,
    expiresAt: true,
    createdAt: true,
    invitedBy: { select: { id: true, fullName: true } },
} satisfies Prisma.InvitationSelect;

export type CreateInvitationDto = z.infer<typeof createInvitationSchema>;
export type AcceptInviteDto = z.infer<typeof acceptInviteSchema>;
export type ListInvitationsQuery = z.infer<typeof listInvitationsQuerySchema>;