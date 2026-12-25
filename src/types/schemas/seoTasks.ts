import { z } from "zod";
import { TASK_CATEGORIES, TASK_SOURCES } from "@/shared/seo-tasks/types";

const category = z.enum(TASK_CATEGORIES);
const source = z.enum(TASK_SOURCES);
const text = (max: number) => z.string().max(max);

export const taskDraftSchema = z.object({
  key: text(300),
  category,
  type: text(80),
  source,
  title: text(240),
  detail: text(800),
  steps: z.array(text(500)).max(30),
  evidence: z.array(text(500)).max(20),
  expect: text(500),
  url: text(600).nullable(),
  query: text(300).nullable(),
  priority: z.number().min(0).max(100),
  estClicks: z.number().min(0).nullable(),
  covers: z.array(text(300)).max(300).optional(),
});

const baseline = z.object({
  clicks: z.number(),
  impressions: z.number(),
  position: z.number(),
  start: text(10),
  end: text(10),
  local: z
    .object({
      trackerId: text(80),
      keyword: text(300).nullable(),
      score: z.number(),
      top3Share: z.number(),
      at: text(40),
    })
    .optional(),
});

export const seoTasksSchema = z.object({ projectId: z.string().min(1) });

export const syncSeoTasksSchema = z.object({
  projectId: z.string().min(1),
  drafts: z.array(taskDraftSchema).max(200),
  detectedKeys: z.array(text(300)).max(3000),
  completeSources: z.array(source).max(TASK_SOURCES.length),
  withdrawnKeys: z.array(text(300)).max(1000).optional(),
  gsc: z
    .object({
      clicks: z.number(),
      impressions: z.number(),
      position: z.number().nullable(),
    })
    .nullable(),
});

export const updateSeoTaskSchema = z.object({
  projectId: z.string().min(1),
  id: z.string().min(1),
  status: z.enum(["open", "doing", "done", "dismissed"]),
  baseline: baseline.nullable(),
});

export const addSeoTaskSchema = z.object({
  projectId: z.string().min(1),
  title: text(240).min(3),
  detail: text(800),
  steps: z.array(text(500)).max(30),
  category,
  url: text(600).nullable(),
  priority: z.number().int().min(0).max(100),
});

export const removeSeoTaskSchema = z.object({
  projectId: z.string().min(1),
  id: z.string().min(1),
});

export const taskDetailsSchema = z.object({
  assignee: z.string().trim().max(80).nullable().optional(),
  dueDate: z.iso.date().nullable().optional(),
  proposal: z.string().trim().max(4000).nullable().optional(),
  draftUrl: z
    .url({ protocol: /^https?$/ })
    .max(600)
    .nullable()
    .optional(),
});

export const updateSeoTaskDetailsSchema = taskDetailsSchema
  .pick({ assignee: true, dueDate: true })
  .extend({ projectId: z.string().min(1), id: z.string().min(1) });

export const decideSeoTaskSchema = z.object({
  projectId: z.string().min(1),
  id: z.string().min(1),
  approval: z.enum(["approved", "declined"]),
});
