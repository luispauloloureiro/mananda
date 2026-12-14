const C = require("../../shared/channels");
const S = require("../../shared/schemas");
const { handle } = require("./handle");

function registerPhase2Ipc({ memories, tasks, scheduler }) {
  handle(C.MEMORY_LIST, S.memoryList, (d) => memories.list(d || {}));
  handle(C.MEMORY_CREATE, S.memoryCreate, (d) => memories.save({ ...d, source: "user" }).memory);
  handle(C.MEMORY_UPDATE, S.memoryUpdate, ({ id, ...patch }) => memories.update(id, patch));
  handle(C.MEMORY_DELETE, S.idOnly, ({ id }) => memories.remove(id));

  handle(C.TASK_LIST, null, () => tasks.list().map((t) => tasks.describe(t)));
  handle(C.TASK_CREATE, S.taskCreate, (d) => {
    const task = tasks.create(d);
    scheduler?.refresh();
    return tasks.describe(task);
  });
  handle(C.TASK_UPDATE, S.taskUpdate, ({ id, ...patch }) => {
    const task = tasks.update(id, patch);
    scheduler?.refresh();
    return tasks.describe(task);
  });
  handle(C.TASK_DELETE, S.idOnly, ({ id }) => {
    tasks.remove(id);
    scheduler?.refresh();
    return true;
  });
  handle(C.TASK_HISTORY, null, () => tasks.history(50));
}

module.exports = { registerPhase2Ipc };
