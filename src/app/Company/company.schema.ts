import z from "zod";
import { EmployeeSize } from "../../generated/prisma/enums.js";
import type { Prisma } from "../../generated/prisma/client.js";

export const registerCompanySchema = z.object({
    companyName: z.string().trim().min(2).max(100),
    fullName: z.string().trim().min(3).max(100),
    email: z.string().trim().toLowerCase().pipe(z.email()),
    password: z.string().min(8).max(64),
}).strict();

export const updateCompanySchema = z.object({
    name: z.string().trim().min(2).max(100),
    employeeSize: z.enum(EmployeeSize).nullable(),
    industry: z.string().trim().max(100).nullable(),
    foundedIn: z.number().int().min(1800).max(new Date().getFullYear()).nullable(),
    location: z.string().trim().max(200).nullable(),
    website: z.url().nullable()
}).partial().strict();

export const companySelect = {
    id: true,
    name: true,
    employeeSize: true,
    industry: true,
    foundedIn: true,
    location: true,
    website: true,
    createdAt: true,
    updatedAt: true,
} satisfies Prisma.CompanySelect;

export type RegisterCompanyDto = z.infer<typeof registerCompanySchema>;
export type UpdateCompanyDto = z.infer<typeof updateCompanySchema>;