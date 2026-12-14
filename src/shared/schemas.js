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
  })
  .partial()
  .strict();

const apiKey = z.object({ apiKey: z.string().trim().min(8).max(500) }).strict();

const chatSend = z
  .object({
    conversationId: id.nullable().optional(),
    text: z.string().trim().min(1).max(50000),
  })
  .strict();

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
  tools: { fsList, fsRead, fsWrite, terminalRun },
};
