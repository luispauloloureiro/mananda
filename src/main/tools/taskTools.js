const schemas = require("../../shared/schemas");
const { formatSchedule } = require("../scheduler/schedule");

const taskSchedule = {
  name: "task_schedule",
  description:
    "Agenda um lembrete ou tarefa do agente. Converta pedidos como 'amanhã às 9h' para schedule {type:'once', at:'<ISO local com fuso>'} usando a data/hora atual do system prompt. Recorrente: {type:'daily', time:'HH:MM'} ou {type:'weekly', weekday:0-6, time:'HH:MM'}. kind='reminder' avisa o usuário; kind='agent_task' executa o prompt na hora marcada (ações sensíveis ainda pedem aprovação).",
  risk: "escrita",
  parameters: {
    type: "object",
    properties: {
      title: { type: "string", description: "Título curto do lembrete/tarefa." },
      kind: { type: "string", enum: ["reminder", "agent_task"] },
      prompt: { type: "string", description: "Instrução a executar (obrigatório para agent_task)." },
      schedule: {
        type: "object",
        properties: {
          type: { type: "string", enum: ["once", "daily", "weekly"] },
          at: { type: "string", description: "Data/hora ISO para once." },
          time: { type: "string", description: "HH:MM para daily/weekly." },
          weekday: { type: "integer", description: "0=domingo ... 6=sábado, para weekly." },
        },
        required: ["type"],
        additionalProperties: false,
      },
    },
    required: ["title", "schedule"],
    additionalProperties: false,
  },
  schema: schemas.tools.taskSchedule,
  prepare(args) {
    if (args.kind === "agent_task" && !args.prompt) throw new Error("Tarefa do agente precisa de prompt.");
    return {
      scopeKey: "tarefas",
      summary: `Agendar ${args.kind === "agent_task" ? "tarefa" : "lembrete"}: "${args.title}"`,
      details: `${formatSchedule(args.schedule)}${args.prompt ? `\n\nPrompt: ${args.prompt}` : ""}`,
    };
  },
  async execute(args, ctx) {
    const task = ctx.tasks.create(args);
    ctx.scheduler?.refresh();
    return { scheduled: true, id: task.id, title: task.title, when: formatSchedule(task.schedule), nextRunAt: new Date(task.nextRunAt).toISOString() };
  },
};

const taskList = {
  name: "task_list",
  description: "Lista lembretes e tarefas agendadas, com próxima execução.",
  risk: "leitura",
  parameters: { type: "object", properties: {}, additionalProperties: false },
  schema: schemas.tools.taskList,
  prepare() { return { scopeKey: "tarefas", summary: "Listar tarefas agendadas", details: "" }; },
  async execute(_args, ctx) {
    const items = ctx.tasks.list().map((t) => ({
      id: t.id, title: t.title, kind: t.kind, enabled: t.enabled,
      when: formatSchedule(t.schedule),
      nextRunAt: t.nextRunAt ? new Date(t.nextRunAt).toISOString() : null,
    }));
    return { total: items.length, tasks: items };
  },
};

const taskCancel = {
  name: "task_cancel",
  description: "Cancela (apaga) um lembrete/tarefa pelo id. Sempre pede aprovação.",
  risk: "escrita",
  parameters: {
    type: "object",
    properties: { id: { type: "string", description: "Id da tarefa." } },
    required: ["id"],
    additionalProperties: false,
  },
  schema: schemas.tools.taskCancel,
  prepare(args, ctx) {
    const t = ctx.tasks.get(args.id);
    if (!t) throw new Error("Tarefa não encontrada.");
    return { scopeKey: "tarefas", forceAsk: true, summary: `Cancelar "${t.title}"`, details: formatSchedule(t.schedule) };
  },
  async execute(args, ctx) {
    ctx.tasks.remove(args.id);
    ctx.scheduler?.refresh();
    return { cancelled: true, id: args.id };
  },
};

module.exports = { taskSchedule, taskList, taskCancel };
