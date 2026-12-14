const { fsList, fsRead, fsWrite } = require("../tools/fsTools");
const { terminalRun } = require("../tools/terminalTool");

const TOOLS = [fsList, fsRead, fsWrite, terminalRun];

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
