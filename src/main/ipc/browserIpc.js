const C = require("../../shared/channels");
const schemas = require("../../shared/schemas");
const { handle } = require("./handle");

function registerBrowserIpc({ browser }) {
  handle(C.BROWSER_STATE, null, () => browser.state());
  handle(C.BROWSER_FOCUS, null, () => browser.focus());
  handle(C.BROWSER_CLOSE, null, () => browser.close());
  handle(C.BROWSER_RESUME, null, () => browser.resume());
  handle(C.BROWSER_CLEAR_PROFILE, null, () => browser.clearProfile());
  handle(C.BROWSER_SET_BOUNDS, schemas.browserBounds, (b) => browser.setBounds(b));
  handle(C.BROWSER_SET_VISIBLE, schemas.browserVisible, ({ visible }) => browser.setVisible(visible));
  handle(C.BROWSER_NAVIGATE, schemas.browserNavigate, ({ action }) => browser.navigate(action));
}

module.exports = { registerBrowserIpc };
