import { useState } from "react";
import type { DashboardSummary } from "../lib/types";

interface SummaryHeroProps {
  summary: DashboardSummary;
}

export function SummaryHero({ summary }: SummaryHeroProps) {
  const [showSecondary, setShowSecondary] = useState(() => {
    try {
      return sessionStorage.getItem("summary-secondary-open") === "true";
    } catch {
      return false;
    }
  });

  const toggleSecondary = () => {
    const next = !showSecondary;
    setShowSecondary(next);
    try {
      sessionStorage.setItem("summary-secondary-open", String(next));
    } catch {
      // ignore
    }
  };

  const failing = summary.failedRuns ?? 0;
  const openNotes = summary.openNotes ?? 0;

  const secondaryCards = [
    { label: "Explorations", value: summary.explorations, cls: "" },
    { label: "Codified", value: summary.codifiedTests, cls: "" },
    { label: "Runs", value: summary.runs, cls: "" },
    { label: "Evidence", value: summary.evidenceFiles, cls: "" },
    { label: "Passed", value: summary.passedRuns, cls: "val-green" },
    { label: "Annotations", value: summary.annotations ?? 0, cls: "" },
    { label: "Bug Reports", value: summary.bugReports, cls: "" },
  ];

  return (
    <section id="summary">
      <div className="summary-hero">
        <article className="card-hero">
          <div className="label">Total Scenarios</div>
          <div className="value">{summary.scenarios}</div>
        </article>
        <article className={`card-hero${failing > 0 ? " accent-red" : ""}`}>
          <div className="label">Failing</div>
          <div className="value">{failing}</div>
        </article>
        <article className={`card-hero${openNotes > 0 ? " accent-amber" : ""}`}>
          <div className="label">Open Notes</div>
          <div className="value">{openNotes}</div>
        </article>
      </div>

      <button type="button" className="summary-toggle-btn" onClick={toggleSecondary}>
        <span style={{ fontSize: "12px" }}>{showSecondary ? "▲" : "▼"}</span>
        {showSecondary ? "Hide secondary metrics" : "View all metrics"}
      </button>

      {showSecondary && (
        <div className="summary-secondary open">
          {secondaryCards.map(({ label, value, cls }) => (
            <article key={label} className="card-mini">
              <div className="label">{label}</div>
              <div className={`value${cls ? ` ${cls}` : ""}`}>{value}</div>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
