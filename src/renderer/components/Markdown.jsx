import React from "react";
import ReactMarkdown from "react-markdown";

// Sem HTML cru: react-markdown ignora HTML por padrão (não usamos rehype-raw).
// Links só abrem via main (http/https), nunca navegando a janela.
export default function Markdown({ text }) {
  return (
    <div className="md">
      <ReactMarkdown
        components={{
          a: ({ href, children }) => (
            <a
              href={href}
              onClick={(e) => {
                e.preventDefault();
                if (href && /^https?:\/\//i.test(href)) window.mananda.app.openExternal(href);
              }}
            >
              {children}
            </a>
          ),
        }}
      >
        {text}
      </ReactMarkdown>
    </div>
  );
}
