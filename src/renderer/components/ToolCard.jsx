import React, { useState } from "react";
import { FolderOpen, FileText, FilePen, Terminal, Wrench, Check, X, Loader2, ChevronDown } from "lucide-react";

const ICONS = { fs_list: FolderOpen, fs_read: FileText, fs_write: FilePen, terminal_run: Terminal };
const LABELS = {
  fs_list: "Listar pasta",
  fs_read: "Ler arquivo",
  fs_write: "Escrever arquivo",
  terminal_run: "Executar comando",
};

function argSummary(name, args) {
  if (!args) return "";
  if (name === "terminal_run") return args.command;
  return args.path || "";
}

export default function ToolCard({ item }) {
  const [open, setOpen] = useState(false);
  const Icon = ICONS[item.name] || Wrench;
  const failed = item.status === "done" && item.ok === false;
  return (
    <div className={"tool-card" + (failed ? " failed" : "")}>
      <button className="tool-head" onClick={() => setOpen((o) => !o)} aria-expanded={open}>
        <Icon size={16} />
        <span className="tool-name">{LABELS[item.name] || item.name}</span>
        <span className="tool-arg">{argSummary(item.name, item.args)}</span>
        <span className="tool-state">
          {item.status === "running" ? <Loader2 size={15} className="spin" /> : failed ? <X size={15} /> : <Check size={15} />}
        </span>
        <ChevronDown size={14} className={open ? "chev open" : "chev"} />
      </button>
      {open && <pre className="tool-out">{item.output || "(sem saída)"}</pre>}
    </div>
  );
}
