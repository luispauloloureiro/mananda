// Canais IPC. O preload (sandbox) não pode dar require neste arquivo, então os
// nomes são replicados lá; tests/channels.test.js garante que continuam iguais.
module.exports = {
  SETTINGS_GET: "settings:get",
  SETTINGS_UPDATE: "settings:update",
  SETTINGS_SET_API_KEY: "settings:setApiKey",
  SETTINGS_CLEAR_API_KEY: "settings:clearApiKey",
  SETTINGS_TEST: "settings:testConnection",
  SETTINGS_ADD_FOLDER: "settings:addFolder",
  SETTINGS_REMOVE_FOLDER: "settings:removeFolder",
  CHAT_SEND: "chat:send",
  CHAT_STOP: "chat:stop",
  CHAT_EVENT: "chat:event",
  APPROVAL_RESPOND: "approvals:respond",
  APPROVAL_PENDING: "approvals:pending",
  CONV_LIST: "conversations:list",
  CONV_GET: "conversations:get",
  CONV_DELETE: "conversations:delete",
  CONV_RENAME: "conversations:rename",
  ACTIVITY_LIST: "activity:list",
  ACTIVITY_EXPORT: "activity:export",
  APP_OPEN_EXTERNAL: "app:openExternal",
};
