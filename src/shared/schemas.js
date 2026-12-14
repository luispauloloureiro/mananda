const { z } = require("zod");

const id = z.string().min(1).max(100);

const settingsPatch = z
  .object({
    baseUrl: z
      .string()
      .trim()
      .url()
      .refine((u) => /^https?:\/\//i.test(u), "A URL deve ser http(s)")
      .transform((u) => u.replace(/\/+$/, "")),
    model: z.string().trim().min(1).max(200),
    theme: z.enum(["dark", "light"]),
    maxIterations: z.number().int().min(1).max(30),
    toolPermissions: z.record(z.string().max(60), z.enum(["allow", "ask", "deny"])),
    autoSaveMemories: z.boolean(),
    searchUrl: z.string().trim().min(10).max(500).refine((u) => u.includes("{query}"), "A URL de busca precisa conter {query}"),
    globalShortcut: z.string().trim().min(3).max(60),
    browserAllowLocal: z.boolean(),
  })
  .partial()
  .strict();

const apiKey = z.object({ apiKey: z.string().trim().min(8).max(500) }).strict();

const attachment = z
  .object({
    name: z.string().min(1).max(200),
    mime: z.string().max(100),
    size: z.number().int().min(0).max(20 * 1024 * 1024),
    dataBase64: z.string().max(8 * 1024 * 1024),
  })
  .strict();
const chatSend = z
  .object({
    conversationId: id.nullable().optional(),
    text: z.string().trim().max(50000),
    attachments: z.array(attachment).max(5).optional(),
  })
  .strict()
  .refine((d) => d.text.length > 0 || (d.attachments || []).length > 0, "Envie um texto ou ao menos um anexo.");

const approvalRespond = z
  .object({
    id,
    decision: z.enum(["approve", "deny"]),
    always: z.boolean().optional(),
  })
  .strict();

const idOnly = z.object({ id }).strict();
const rename = z.object({ id, title: z.string().trim().min(1).max(120) }).strict();
const search = z.object({ query: z.string().max(200).optional() }).strict().optional();
const activityList = z
  .object({
    tool: z.string().max(60).optional(),
    status: z.string().max(30).optional(),
    limit: z.number().int().min(1).max(2000).optional(),
  })
  .strict()
  .optional();
const exportReq = z.object({ format: z.enum(["json", "csv"]) }).strict();
const externalUrl = z.object({ url: z.string().url().max(2000) }).strict();

// ---- Argumentos das ferramentas ----
const fsList = z.object({ path: z.string().min(1).max(1000) }).strict();
const fsRead = z
  .object({
    path: z.string().min(1).max(1000),
    maxBytes: z.number().int().min(1).max(200000).optional(),
  })
  .strict();
const fsWrite = z
  .object({
    path: z.string().min(1).max(1000),
    content: z.string().max(2000000),
    overwrite: z.boolean().optional(),
  })
  .strict();
const memorySave = z.object({
  text: z.string().trim().min(1).max(2000),
  tags: z.array(z.string().trim().min(1).max(40)).max(10).optional(),
  scope: z.enum(["global", "project"]).optional(),
  projectId: id.optional(),
}).strict();
const memorySearch = z.object({ query: z.string().trim().min(1).max(500), limit: z.number().int().min(1).max(50).optional() }).strict();
const memoryForget = z.object({ id }).strict();
const schedule = z.object({
  type: z.enum(["once", "daily", "weekly"]),
  at: z.string().max(60).optional(),
  time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).optional(),
  weekday: z.number().int().min(0).max(6).optional(),
}).strict();
const taskSchedule = z.object({
  title: z.string().trim().min(1).max(200),
  kind: z.enum(["reminder", "agent_task"]).optional(),
  prompt: z.string().max(5000).optional(),
  schedule,
}).strict();
const taskList = z.object({}).strict();
const taskCancel = z.object({ id }).strict();
const webFetch = z.object({ url: z.string().trim().min(4).max(2000) }).strict();
const webSearch = z.object({ query: z.string().trim().min(1).max(500) }).strict();
const browserOpen = z.object({ url: z.string().trim().min(4).max(2000) }).strict();
const browserRead = z.object({}).strict();
const browserClick = z.object({
  text: z.string().trim().min(1).max(200).optional(),
  selector: z.string().trim().min(1).max(500).optional(),
}).strict().refine((d) => d.text || d.selector, "Informe text ou selector.");
const browserType = z.object({ selector: z.string().trim().min(1).max(500), text: z.string().max(5000) }).strict();
const browserScreenshot = z.object({}).strict();
const browserClose = z.object({}).strict();
const browserBounds = z.object({
  x: z.number().min(-10000).max(10000), y: z.number().min(-10000).max(10000),
  width: z.number().min(0).max(10000), height: z.number().min(0).max(10000),
}).strict();
const browserVisible = z.object({ visible: z.boolean() }).strict();
const browserNavigate = z.object({ action: z.enum(["back", "forward", "reload"]) }).strict();
const memoryCreate = memorySave.extend({ source: z.enum(["user", "agent"]).optional() }).strict();
const memoryUpdate = z.object({
  id, text: z.string().trim().min(1).max(2000).optional(),
  tags: z.array(z.string().trim().min(1).max(40)).max(10).optional(),
  scope: z.enum(["global", "project"]).optional(), projectId: id.nullable().optional(),
}).strict();
const memoryList = z.object({
  scope: z.enum(["global", "project"]).optional(), projectId: id.optional(),
  query: z.string().max(200).optional(),
}).strict().optional();
const taskCreate = taskSchedule;
const taskUpdate = z.object({ id, title: z.string().trim().min(1).max(200).optional(), enabled: z.boolean().optional(), schedule: schedule.optional() }).strict();
const terminalRun = z
  .object({
    command: z.string().min(1).max(4000),
    cwd: z.string().min(1).max(1000).optional(),
  })
  .strict();

module.exports = {
  settingsPatch,
  apiKey,
  chatSend,
  approvalRespond,
  idOnly,
  rename,
  search,
  activityList,
  exportReq,
  externalUrl,
  attachment, browserBounds, browserVisible, browserNavigate, memoryCreate, memoryUpdate, memoryList, taskCreate, taskUpdate,
  tools: { fsList, fsRead, fsWrite, terminalRun, memorySave, memorySearch, memoryForget, taskSchedule, taskList, taskCancel, webFetch, webSearch, browserOpen, browserRead, browserClick, browserType, browserScreenshot, browserClose },
};
