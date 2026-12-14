import React, { useState } from "react";
import { MessageSquare, Activity as ActivityIcon, Settings as SettingsIcon, Brain, AlarmClock } from "lucide-react";
import Chat from "./pages/Chat.jsx";
import Activity from "./pages/Activity.jsx";
import Settings from "./pages/Settings.jsx";
import Memory from "./pages/Memory.jsx";
import Tasks from "./pages/Tasks.jsx";
import { useChat } from "./hooks/useChat.js";
import { useSettings } from "./hooks/useSettings.js";

const NAV = [
  { id: "chat", label: "Chat", icon: MessageSquare },
  { id: "memory", label: "Memória", icon: Brain },
  { id: "tasks", label: "Tarefas", icon: AlarmClock },
  { id: "activity", label: "Atividade", icon: ActivityIcon },
  { id: "settings", label: "Configurações", icon: SettingsIcon },
];

export default function App() {
  const [page, setPage] = useState("chat");
  const chat = useChat();
  const { settings, apply } = useSettings();

  return (
    <div className="shell">
      <nav className="rail" aria-label="Navegação">
        <div className="logo" title="Mananda"><span className="orb" /></div>
        {NAV.map(({ id, label, icon: Icon }) => (
          <button key={id} className={"rail-btn" + (page === id ? " active" : "")} onClick={() => setPage(id)} aria-label={label} title={label}>
            <Icon size={20} />
          </button>
        ))}
      </nav>
      <main className="content">
        {page === "chat" && (
          <Chat
            chat={chat}
            settings={settings}
            apply={apply}
            hasApiKey={!!settings?.hasApiKey}
            hasFolders={!!settings?.authorizedFolders?.length}
            goSettings={() => setPage("settings")}
          />
        )}
        {page === "memory" && <Memory settings={settings} />}
        {page === "tasks" && <Tasks />}
        {page === "activity" && <Activity />}
        {page === "settings" && <Settings settings={settings} apply={apply} />}
      </main>
    </div>
  );
}
