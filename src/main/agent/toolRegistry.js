const { fsList, fsRead, fsWrite } = require("../tools/fsTools");
const { terminalRun } = require("../tools/terminalTool");
const { memorySave, memorySearch, memoryForget } = require("../tools/memoryTools");
const { taskSchedule, taskList, taskCancel } = require("../tools/taskTools");
const { webFetch, webSearch } = require("../tools/webTools");
const { browserOpen, browserRead, browserClick, browserType, browserScreenshot, browserClose } = require("../tools/browserTools");

const TOOLS = [fsList, fsRead, fsWrite, terminalRun, memorySave, memorySearch, memoryForget, taskSchedule, taskList, taskCancel, webFetch, webSearch, browserOpen, browserRead, browserClick, browserType, browserScreenshot, browserClose];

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
