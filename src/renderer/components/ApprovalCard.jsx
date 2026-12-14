import React, { useState } from "react";
import { ShieldAlert, ShieldQuestion } from "lucide-react";

export default function ApprovalCard({ approval, onRespond }) {
  const [always, setAlways] = useState(false);
  const [busy, setBusy] = useState(false);
  const answer = async (decision) => {
    setBusy(true);
    await onRespond(approval.id, decision, always);
  };
  const Icon = approval.reinforced ? ShieldAlert : ShieldQuestion;
  return (
    <div className={"approval" + (approval.reinforced ? " reinforced" : "")} role="alertdialog" aria-label="Aprovação necessária">
      <div className="approval-title">
        <Icon size={18} />
        <strong>{approval.reinforced ? "Aprovação reforçada" : "Preciso da sua aprovação"}</strong>
      </div>
      <p className="approval-summary">{approval.summary}</p>
      {approval.warning && <p className="approval-warning">{approval.warning}</p>}
      <pre className="approval-details">{approval.details}</pre>
      {approval.canAlways && (
        <label className="always">
          <input type="checkbox" checked={always} onChange={(e) => setAlways(e.target.checked)} />
          Permitir sempre para esta pasta
        </label>
      )}
      <div className="approval-actions">
        <button className="btn ghost" disabled={busy} onClick={() => answer("deny")}>
          Negar
        </button>
        <button className="btn primary" disabled={busy} onClick={() => answer("approve")} autoFocus>
          Aprovar
        </button>
      </div>
    </div>
  );
}
