import type { Prisma, PrismaClient, Project, Role } from "../../generated/prisma/client.js";
import { BaseDao } from "../../shared/dao/base.dao.js";
import { projectDetailSelect, projectSelect } from "./project.schema.js";

export class ProjectDao extends BaseDao<
    Project,
    string,
    Prisma.ProjectUncheckedCreateInput,
    Prisma.ProjectUpdateInput,
    Prisma.ProjectWhereInput
> {
    constructor(private readonly prisma: PrismaClient){
        super(prisma.project, "Project");
    }

    async getCompanyId(userId: string) {
        const u = await this.prisma.user.findUnique({ where: { id: userId }, select: { companyId: true } });
        return u?.companyId ?? null;
    }

    createWithCreator(data: Omit<Prisma.ProjectUncheckedCreateInput, "createdById">, creatorId: string) {
        return this.prisma.$transaction(async (tx) => {
            const project = await tx.project.create({
                data: { ...data, createdById: creatorId },
                select: projectSelect,
            })
            await tx.projectMember.create({
                data: { projectId: project.id, userId: creatorId, role: "ADMIN" }
            })
            return project;
        })
    }

    findScoped(id: string, scope: Prisma.ProjectWhereInput) {
        return this.prisma.project.findFirst({ where: { id, ...scope }, select: projectDetailSelect })
    }

    async tagsInCompany(tagIds: string[], companyId: string) {
        const unique = [...new Set(tagIds)];
        const count = await this.prisma.tag.count({ where: { id: { in: unique }, companyId } });
        return count === unique.length;
    }
    
    existsInCompany(id: string, companyId: string) {
        return this.prisma.project.count({ where: { id, companyId } }).then((c) => c > 0);
    }

    userInCompany(userId: string, companyId: string) {
        return this.prisma.user.count({ where: { id: userId, companyId } }).then((c) => c > 0)
    }

    addMember(projectId: string, userId: string, role: Role) {
        return this.prisma.projectMember.create({
            data: { projectId, userId, role },
            select: { projectId: true, userId: true, role: true, joinedAt: true }
        })
    }

    removeMember(projectId: string, userId: string, actorId: string) {
        return this.prisma.$transaction(async (tx) => {
            const removed = await tx.projectMember.deleteMany({ where: { projectId, userId } });
            if(removed.count === 0) return { removed: 0, unassigned: 0 };

            const tasks = await tx.task.updateMany({
                where: { projectId, assigneeId: userId },
                data: { assigneeId: null }
            });

            if(tasks.count > 0){
                await tx.activity.create({
                    data: {
                        projectId,
                        actorId,
                        action: "member.removed",
                        metadata: { userId, unassignedTasks: tasks.count }
                    }
                })
            }

            return { removed: removed.count, unassigned: tasks.count };
        })
    }

    listMembers(projectId: string) {
        return this.prisma.projectMember.findMany({
            where: { projectId },
            select: {
                role: true,
                joinedAt: true,
                user: { select: { id: true, fullName: true, email: true, avatarUrl: true, jobTitle: true } },
            },
            orderBy: { joinedAt: "asc" },
        });
    }

    setArchived(id: string, archived: boolean, actorId: string) {
        return this.prisma.$transaction(async (tx) => {
            const project = await tx.project.update({
                where: { id },
                data: { status: archived ? "ARCHIVED" : "ACTIVE" },
                select: projectSelect
            });

            await tx.activity.create({
                data: { projectId: id, actorId, action: archived ? "project.archived" : "project.unarchived"}
            });

            return project;
        })
    }
}