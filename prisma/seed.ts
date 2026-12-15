import bcrypt from "bcryptjs";
import { prisma } from "../src/lib/prisma.js";
import { DEFAULT_STATUSES } from "../src/app/Company/company.dao.js"


const PASSWORD = "Password123!";
const COMPANY_NAME = "Demo Co";

const USERS = [
    { fullName: "Alice Admin", email: "admin@demo.test", role: "ADMIN", jobTitle: "Founder" },
    { fullName: "Bob Builder", email: "bob@demo.test", role: "EMPLOYEE", jobTitle: "Backend Developer" },
    { fullName: "Carol Coder", email: "carol@demo.test", role: "EMPLOYEE", jobTitle: "Frontend Developer" },
    { fullName: "Dave Tester", email: "dave@demo.test", role: "EMPLOYEE", jobTitle: "QA Engineer" },
    { fullName: "Pat Portal", email: "portal@demo.test", role: "PROJECT_OWNER", jobTitle: "Account Owner" },
] as const;

const TAGS = ["Frontend", "Backend", "Bug", "Enhancement", "UI/UX", "Documentation", "Testing", "DevOps"];

const PROJECTS = [
    { name: "Website Revamp", description: "New marketing site", members: ["admin", "bob", "carol", "dave"] },
    { name: "Mobile App", description: "Customer mobile app", members: ["admin", "bob", "carol"] },
] as const;

type SeedTask = {
    key: string;
    project: number;
    type: "TASK" | "FEATURE" | "ISSUE";
    title: string;
    status: string;
    priority: "LOW" | "MEDIUM" | "HIGH" | "URGENT";
    billingType?: "BILLABLE" | "NON_BILLABLE";
    assignee?: string; // email prefix
    tags?: string[];
    parent?: string; // key of another seed task
    dueInDays?: number;
};

const TASKS: SeedTask[] = [
    { key: "login", project: 0, type: "FEATURE", title: "User login page", status: "In Progress", priority: "HIGH", billingType: "BILLABLE", assignee: "carol", tags: ["Frontend"], dueInDays: 7 },
    { key: "login-form", project: 0, type: "TASK", title: "Build login form", status: "In Review", priority: "MEDIUM", assignee: "carol", tags: ["Frontend", "UI/UX"], parent: "login", dueInDays: 3 },
    { key: "login-api", project: 0, type: "TASK", title: "Connect login API", status: "Assigned", priority: "MEDIUM", assignee: "bob", tags: ["Backend"], parent: "login", dueInDays: 5 },
    { key: "login-tests", project: 0, type: "TASK", title: "Test login flow", status: "Unassigned", priority: "LOW", tags: ["Testing"], parent: "login" },
    { key: "nav-bug", project: 0, type: "ISSUE", title: "Navbar overlaps content on mobile", status: "Open", priority: "URGENT", assignee: "carol", tags: ["Bug", "Frontend"], dueInDays: 1 },
    { key: "slow-page", project: 0, type: "ISSUE", title: "Home page loads slowly", status: "Testing", priority: "HIGH", assignee: "dave", tags: ["Bug"], dueInDays: 2 },
    { key: "deploy", project: 0, type: "TASK", title: "Set up staging deployment", status: "In Staging", priority: "MEDIUM", assignee: "bob", tags: ["DevOps"] },
    { key: "docs", project: 0, type: "TASK", title: "Write API documentation", status: "Completed", priority: "LOW", assignee: "bob", tags: ["Documentation"] },
    { key: "push", project: 1, type: "FEATURE", title: "Push notifications", status: "Open", priority: "HIGH", billingType: "BILLABLE", assignee: "bob", tags: ["Backend", "Enhancement"], dueInDays: 14 },
    { key: "onboarding", project: 1, type: "TASK", title: "Design onboarding screens", status: "On Hold", priority: "MEDIUM", assignee: "carol", tags: ["UI/UX"] },
    { key: "crash", project: 1, type: "ISSUE", title: "App crashes on startup (Android 12)", status: "Failed", priority: "URGENT", assignee: "bob", tags: ["Bug"], dueInDays: 2 },
];

const DAY = 24 * 60 * 60 * 1000;

async function main() {
    if (await prisma.company.findFirst({ where: { name: COMPANY_NAME } })) {
        console.log(`"${COMPANY_NAME}" already exists, nothing to do. Run "npx prisma migrate reset" to start fresh.`);
        return;
    }

    const passwordHash = await bcrypt.hash(PASSWORD, 12);

    await prisma.$transaction(async (tx) => {
        const company = await tx.company.create({
            data: { name: COMPANY_NAME, employeeSize: "SIZE_1_10", industry: "Software", foundedIn: 2020, location: "Hyderabad, India" },
        });

        // statuses
        await tx.workflowStatus.createMany({
            data: DEFAULT_STATUSES.map(([name, category], i) => ({
                name, category, position: i + 1, isDefault: i === 0, companyId: company.id,
            })),
        });
        const statuses = await tx.workflowStatus.findMany({ where: { companyId: company.id } });
        const statusId = new Map(statuses.map((s) => [s.name, s.id]));

        // tags
        await tx.tag.createMany({ data: TAGS.map((name) => ({ name, companyId: company.id })) });
        const tags = await tx.tag.findMany({ where: { companyId: company.id } });
        const tagId = new Map(tags.map((t) => [t.name, t.id]));

        // team
        const team = await tx.team.create({ data: { name: "Engineering", companyId: company.id } });

        // users
        const users = new Map<string, string>(); // email prefix -> id
        for (const u of USERS) {
            const created = await tx.user.create({
                data: {
                    ...u,
                    password: passwordHash,
                    emailVerifiedAt: new Date(),
                    companyId: company.id,
                    teamId: u.role === "ADMIN" ? null : team.id,
                },
                select: { id: true },
            });
            users.set(u.email.split("@")[0], created.id);
        }
        const adminId = users.get("admin")!;

        // projects and members
        const projectIds: string[] = [];
        for (const p of PROJECTS) {
            const project = await tx.project.create({
                data: {
                    name: p.name,
                    description: p.description,
                    companyId: company.id,
                    createdById: adminId,
                    startDate: new Date(),
                    endDate: new Date(Date.now() + 60 * DAY),
                },
            });
            projectIds.push(project.id);
            await tx.projectMember.createMany({
                data: p.members.map((m) => ({
                    projectId: project.id,
                    userId: users.get(m)!,
                    role: m === "admin" ? "ADMIN" : "EMPLOYEE",
                })),
            });
        }

        // tasks (parents come before their subtasks in the list)
        const taskIds = new Map<string, string>();
        for (const t of TASKS) {
            const sid = statusId.get(t.status)!;
            const projectId = projectIds[t.project];
            const task = await tx.task.create({
                data: {
                    title: t.title,
                    description: `Seeded ${t.type.toLowerCase()}: ${t.title}.`,
                    type: t.type,
                    priority: t.priority,
                    billingType: t.billingType ?? "NON_BILLABLE",
                    requestDate: new Date(Date.now() - 3 * DAY),
                    startDate: new Date(Date.now() - DAY),
                    dueDate: t.dueInDays ? new Date(Date.now() + t.dueInDays * DAY) : null,
                    projectId,
                    statusId: sid,
                    assigneeId: t.assignee ? users.get(t.assignee) : null,
                    parentId: t.parent ? taskIds.get(t.parent) : null,
                    createdById: adminId,
                    tags: { connect: (t.tags ?? []).map((name) => ({ id: tagId.get(name)! })) },
                },
                select: { id: true },
            });
            taskIds.set(t.key, task.id);

            await tx.taskStatusHistory.create({ data: { taskId: task.id, toStatusId: sid, changedById: adminId } });
            await tx.activity.create({ data: { projectId, taskId: task.id, actorId: adminId, action: "task.created" } });
        }

        // a few time logs
        const logs: Array<[string, string, number]> = [
            ["login-form", "carol", 3 * 3600],
            ["login-form", "carol", 90 * 60],
            ["login-api", "bob", 2 * 3600],
            ["nav-bug", "carol", 45 * 60],
            ["deploy", "bob", 4 * 3600],
        ];
        for (const [key, who, seconds] of logs) {
            const startedAt = new Date(Date.now() - DAY);
            await tx.timeLog.create({
                data: {
                    taskId: taskIds.get(key)!,
                    userId: users.get(who)!,
                    startedAt,
                    endedAt: new Date(startedAt.getTime() + seconds * 1000),
                    seconds,
                    note: "Seeded entry",
                },
            });
        }
    }, { timeout: 60_000 });

    console.log(`Seeded "${COMPANY_NAME}". Log in with admin@demo.test / ${PASSWORD}`);
}

main()
    .catch((e) => {
        console.error(e);
        process.exitCode = 1;
    })
    .finally(() => prisma.$disconnect());