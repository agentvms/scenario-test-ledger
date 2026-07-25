import { useState } from "react";

interface PanelProps {
  title: string;
  count?: number;
  defaultOpen?: boolean;
  children: React.ReactNode;
}

export function Panel({ title, count, defaultOpen = false, children }: PanelProps) {
  const [open, setOpen] = useState(defaultOpen);

  const label = count !== undefined ? `${title} (${count})` : title;

  return (
    <div className="panel">
      <button type="button" className="panel-toggle-btn" onClick={() => setOpen((v) => !v)}>
        <span className="arrow">{open ? "▼" : "▶"}</span>
        {label}
      </button>
      {open && <div className="panel-body open">{children}</div>}
    </div>
  );
}
