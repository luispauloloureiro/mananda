const C = require("../../shared/channels");
const { handle } = require("./handle");

function registerBrowserIpc({ browser }) {
  handle(C.BROWSER_STATE, null, () => browser.state());
  handle(C.BROWSER_FOCUS, null, () => browser.focus());
  handle(C.BROWSER_CLOSE, null, () => browser.close());
  handle(C.BROWSER_RESUME, null, () => browser.resume());
  handle(C.BROWSER_CLEAR_PROFILE, null, () => browser.clearProfile());
}

module.exports = { registerBrowserIpc };
