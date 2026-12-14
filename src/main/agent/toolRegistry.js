const { fsList, fsRead, fsWrite } = require("../tools/fsTools");
const { terminalRun } = require("../tools/terminalTool");
const { memorySave, memorySearch, memoryForget } = require("../tools/memoryTools");
const { taskSchedule, taskList, taskCancel } = require("../tools/taskTools");
const { webFetch, webSearch } = require("../tools/webTools");

const TOOLS = [fsList, fsRead, fsWrite, terminalRun, memorySave, memorySearch, memoryForget, taskSchedule, taskList, taskCancel, webFetch, webSearch];

function getTool(name) {
  return TOOLS.find((t) => t.name === name) || null;
}

/** Definições no formato OpenAI `tools`. */
function openAiTools() {
  return TOOLS.map((t) => ({
    type: "function",
    function: { name: t.name, description: t.description, parameters: t.parameters },
  }));
}

module.exports = { TOOLS, getTool, openAiTools };
