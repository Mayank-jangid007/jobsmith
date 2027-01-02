import {
  pgTable, text, timestamp, primaryKey, integer, jsonb, real, boolean, uniqueIndex, index, vector,
} from "drizzle-orm/pg-core"
import type { AdapterAccountType } from "next-auth/adapters"

export const agentRules = pgTable("agent_rule", {
  id: text("id").primaryKey(),
  sourceFile: text("source_file").notNull(),
  section: text("section").notNull(),
  text: text("text").notNull(),
  embeddingModel: text("embedding_model").notNull(),
  embedding: vector("embedding", { dimensions: 768 }).notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
})

export const users = pgTable("user", {
  id: text("id").primaryKey().$defaultFn(() => crypto.randomUUID()),
  name: text("name"),
  email: text("email").unique(),
  emailVerified: timestamp("emailVerified", { mode: "date" }),
  image: text("image"),
  // Only set for email/password accounts; OAuth users leave this null.
  passwordHash: text("passwordHash"),
  createdAt: timestamp("createdAt", { mode: "date" }).defaultNow(),
})

export const accounts = pgTable(
  "account",
  {
    userId: text("userId").notNull().references(() => users.id, { onDelete: "cascade" }),
    type: text("type").$type<AdapterAccountType>().notNull(),
    provider: text("provider").notNull(),
    providerAccountId: text("providerAccountId").notNull(),
    refresh_token: text("refresh_token"),
    access_token: text("access_token"),
    expires_at: integer("expires_at"),
    token_type: text("token_type"),
    scope: text("scope"),
    id_token: text("id_token"),
    session_state: text("session_state"),
  },
  (account) => [primaryKey({ columns: [account.provider, account.providerAccountId] })],
)

export const sessions = pgTable("session", {
  sessionToken: text("sessionToken").primaryKey(),
  userId: text("userId").notNull().references(() => users.id, { onDelete: "cascade" }),
  expires: timestamp("expires", { mode: "date" }).notNull(),
})

export const verificationTokens = pgTable(
  "verificationToken",
  {
    identifier: text("identifier").notNull(),
    token: text("token").notNull(),
    expires: timestamp("expires", { mode: "date" }).notNull(),
  },
  (vt) => [primaryKey({ columns: [vt.identifier, vt.token] })],
)

export const profiles = pgTable("profile", {
  userId: text("userId").primaryKey().references(() => users.id, { onDelete: "cascade" }),
  name: text("name"), headline: text("headline"), email: text("email"),
  phone: text("phone"), location: text("location"),
  yearsExperience: real("yearsExperience"),
  skills: jsonb("skills").$type<string[]>().notNull().default([]),
  links: jsonb("links").$type<string[]>().notNull().default([]),
  summary: text("summary"), education: text("education"),
  targetRoles: jsonb("targetRoles").$type<string[]>().notNull().default([]),
  preferredCities: jsonb("preferredCities").$type<string[]>().notNull().default([]),
  workMode: text("workMode"), expectedCtc: text("expectedCtc"),
  availability: text("availability"), workAuthorization: text("workAuthorization"),
  sponsorshipRequired: text("sponsorshipRequired"),
  willingToRelocate: text("willingToRelocate"), passportStatus: text("passportStatus"), passportExpiry: text("passportExpiry"),
  noticePeriod: text("noticePeriod"),
  currentCtc: text("currentCtc"), gender: text("gender"),
  disabilityStatus: text("disabilityStatus"), veteranStatus: text("veteranStatus"),
  resumeFileName: text("resumeFileName"), resumeText: text("resumeText"),
  resumeData: text("resumeData"), resumeMediaType: text("resumeMediaType"),
  createdAt: timestamp("createdAt", { mode: "date" }).defaultNow(),
  updatedAt: timestamp("updatedAt", { mode: "date" }).defaultNow(),
})

export const subscriptions = pgTable("subscription", {
  id: text("id").primaryKey().$defaultFn(() => crypto.randomUUID()),
  userId: text("userId").notNull().unique().references(() => users.id, { onDelete: "cascade" }),
  plan: text("plan").notNull().default("paid"),
  status: text("status").notNull().default("inactive"),
  provider: text("provider").notNull().default("razorpay"),
  providerCustomerId: text("providerCustomerId"),
  providerSubscriptionId: text("providerSubscriptionId"),
  currentPeriodEnd: timestamp("currentPeriodEnd", { mode: "date" }),
  createdAt: timestamp("createdAt", { mode: "date" }).defaultNow(),
  updatedAt: timestamp("updatedAt", { mode: "date" }).defaultNow(),
})

export const billingOrders = pgTable("billing_order", {
  id: text("id").primaryKey().$defaultFn(() => crypto.randomUUID()),
  userId: text("userId").notNull().references(() => users.id, { onDelete: "cascade" }),
  providerOrderId: text("providerOrderId").notNull().unique(),
  providerPaymentId: text("providerPaymentId"),
  amountPaise: integer("amountPaise").notNull(),
  currency: text("currency").notNull().default("INR"),
  status: text("status").notNull().default("created"),
  createdAt: timestamp("createdAt", { mode: "date" }).defaultNow(),
  updatedAt: timestamp("updatedAt", { mode: "date" }).defaultNow(),
})

export const jobs = pgTable("job", {
  id: text("id").primaryKey(),
  source: text("source").notNull(), externalId: text("externalId").notNull(), slug: text("slug").notNull(),
  company: text("company").notNull(), title: text("title").notNull(), location: text("location").notNull(),
  remote: boolean("remote").notNull().default(false), postedAt: text("postedAt"),
  applyUrl: text("applyUrl").notNull(), linkType: text("linkType"),
  skills: jsonb("skills").$type<string[]>().notNull().default([]),
  description: text("description").notNull().default(""),
  active: boolean("active").notNull().default(true),
  firstSeenAt: timestamp("firstSeenAt", { mode: "date" }).defaultNow(),
  lastSeenAt: timestamp("lastSeenAt", { mode: "date" }).defaultNow(),
}, table => [index("job_active_posted_idx").on(table.active, table.postedAt)])

export interface ActivityEvent {
  at: string; step: string; label: string; detail?: string; screenshot?: string
}

export const applicationRuns = pgTable("application_run", {
  id: text("id").primaryKey().$defaultFn(() => crypto.randomUUID()),
  userId: text("userId").notNull().references(() => users.id, { onDelete: "cascade" }),
  jobKey: text("jobKey").notNull(),
  jobId: text("jobId").notNull(), source: text("source").notNull(), slug: text("slug").notNull(),
  externalId: text("externalId").notNull(), company: text("company").notNull(), title: text("title").notNull(),
  location: text("location").notNull(), applyUrl: text("applyUrl").notNull(),
  skills: jsonb("skills").$type<string[]>().notNull().default([]),
  status: text("status").notNull().default("queued"),
  priority: integer("priority").notNull().default(0),
  stopReason: text("stopReason"), pendingQuestion: text("pendingQuestion"),
  proof: jsonb("proof").$type<Record<string, unknown> | null>(),
  activity: jsonb("activity").$type<ActivityEvent[]>().notNull().default([]),
  claimedBy: text("claimedBy"), claimedAt: timestamp("claimedAt", { mode: "date" }),
  submittedAt: timestamp("submittedAt", { mode: "date" }),
  // Set when the one "agent needs your answer" email for this application
  // has been sent, so later question pauses do not email again.
  pauseNotifiedAt: timestamp("pauseNotifiedAt", { mode: "date" }),
  // True resume-from-question: while the agent holds the same form page
  // open waiting, waitingQuestion holds the asked questions and
  // waitingAnswers the tracker answers not yet consumed by the agent.
  waitingQuestion: jsonb("waitingQuestion").$type<{ text: string; options?: string[]; type?: string }[] | null>(),
  waitingAnswers: jsonb("waitingAnswers").$type<{ question: string; answer: string }[] | null>(),
  waitingUntil: timestamp("waitingUntil", { mode: "date" }),
  // Tailored resume PDF for THIS run's job (base64), generated once
  // and stored so the tracker download is the tailored file, never
  // the original upload. Stripped from tracker poll responses.
  tailoredResumeData: text("tailoredResumeData"),
  tailoredResumeFileName: text("tailoredResumeFileName"),
  tailoredResumeVersion: integer("tailoredResumeVersion"),
  createdAt: timestamp("createdAt", { mode: "date" }).defaultNow(),
  updatedAt: timestamp("updatedAt", { mode: "date" }).defaultNow(),
}, table => [
  uniqueIndex("application_run_user_job_unique").on(table.userId, table.jobKey),
  index("application_run_status_created_idx").on(table.status, table.createdAt),
])

export const savedAnswers = pgTable("saved_answer", {
  id: text("id").primaryKey().$defaultFn(() => crypto.randomUUID()),
  userId: text("userId").notNull().references(() => users.id, { onDelete: "cascade" }),
  question: text("question").notNull(), value: text("value").notNull(),
  createdAt: timestamp("createdAt", { mode: "date" }).defaultNow(),
  updatedAt: timestamp("updatedAt", { mode: "date" }).defaultNow(),
}, table => [uniqueIndex("saved_answer_user_question_unique").on(table.userId, table.question)])

export const refreshRuns = pgTable("refresh_run", {
  id: text("id").primaryKey().$defaultFn(() => crypto.randomUUID()),
  source: text("source").notNull(), status: text("status").notNull(),
  returned: integer("returned").notNull().default(0), eligible: integer("eligible").notNull().default(0),
  stored: integer("stored").notNull().default(0), detail: text("detail"),
  createdAt: timestamp("createdAt", { mode: "date" }).defaultNow(),
})

export const trackerEntries = pgTable("tracker_entry", {
  id: text("id").primaryKey().$defaultFn(() => crypto.randomUUID()),
  userId: text("userId").notNull().references(() => users.id, { onDelete: "cascade" }),
  jobId: text("jobId").notNull(), status: text("status").notNull(),
  company: text("company"), title: text("title"), applyUrl: text("applyUrl"),
  createdAt: timestamp("createdAt", { mode: "date" }).defaultNow(),
  updatedAt: timestamp("updatedAt", { mode: "date" }).defaultNow(),
}, table => [uniqueIndex("tracker_entry_user_job_unique").on(table.userId, table.jobId)])

export const digestPreferences = pgTable("digest_preference", {
  userId: text("userId").primaryKey().references(() => users.id, { onDelete: "cascade" }),
  enabled: boolean("enabled").notNull().default(true),
  lastSentAt: timestamp("lastSentAt", { mode: "date" }),
  updatedAt: timestamp("updatedAt", { mode: "date" }).defaultNow(),
})

export const digestLogs = pgTable("digest_log", {
  id: text("id").primaryKey().$defaultFn(() => crypto.randomUUID()),
  userId: text("userId").notNull().references(() => users.id, { onDelete: "cascade" }),
  status: text("status").notNull(), jobCount: integer("jobCount").notNull().default(0), detail: text("detail"),
  createdAt: timestamp("createdAt", { mode: "date" }).defaultNow(),
})
