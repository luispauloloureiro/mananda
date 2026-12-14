const crypto = require("node:crypto");

const DEFAULT_TIMEOUT_MS = 5 * 60 * 1000;

/**
 * Gerencia cartões de aprovação. A execução da ferramenta fica pausada na Promise
 * até o usuário responder, expirar ou o usuário pressionar "Parar tudo".
 */
class ApprovalManager {
  constructor({ emit, timeoutMs = DEFAULT_TIMEOUT_MS } = {}) {
    this.emit = emit || (() => {});
    this.timeoutMs = timeoutMs;
    this.pending = new Map();
  }

  /**
   * @returns {Promise<{ approved: boolean, always: boolean, reason: 'approved'|'denied'|'expired'|'cancelled' }>}
   */
  request({ conversationId, tool, summary, details, reinforced = false, warning = "", canAlways = false }, signal) {
    const id = crypto.randomUUID();
    const approval = {
      id,
      conversationId: conversationId || null,
      tool,
      summary,
      details,
      reinforced,
      warning,
      canAlways,
      createdAt: Date.now(),
      expiresAt: Date.now() + this.timeoutMs,
    };
    return new Promise((resolve) => {
      const finish = (result) => {
        const entry = this.pending.get(id);
        if (!entry) return;
        clearTimeout(entry.timer);
        if (signal) signal.removeEventListener("abort", entry.onAbort);
        this.pending.delete(id);
        this.emit({ type: "approval_resolved", conversationId: approval.conversationId, id, reason: result.reason });
        resolve(result);
      };
      const timer = setTimeout(() => finish({ approved: false, always: false, reason: "expired" }), this.timeoutMs);
      const onAbort = () => finish({ approved: false, always: false, reason: "cancelled" });
      if (signal) {
        if (signal.aborted) {
          clearTimeout(timer);
          return resolve({ approved: false, always: false, reason: "cancelled" });
        }
        signal.addEventListener("abort", onAbort, { once: true });
      }
      this.pending.set(id, { approval, finish, timer, onAbort });
      this.emit({ type: "approval", conversationId: approval.conversationId, approval });
    });
  }

  respond(id, decision, always = false) {
    const entry = this.pending.get(id);
    if (!entry) return false;
    if (decision === "approve") {
      entry.finish({ approved: true, always: !!always && entry.approval.canAlways, reason: "approved" });
    } else {
      entry.finish({ approved: false, always: false, reason: "denied" });
    }
    return true;
  }

  cancelAll(conversationId) {
    for (const entry of [...this.pending.values()]) {
      if (!conversationId || entry.approval.conversationId === conversationId) {
        entry.finish({ approved: false, always: false, reason: "cancelled" });
      }
    }
  }

  list() {
    return [...this.pending.values()].map((e) => e.approval);
  }
}

module.exports = { ApprovalManager };
