import { useEffect, useState } from "react";
import { useDashboardData } from "../lib/api";
import { Header } from "../components/Header";
import { ScenarioCard } from "../components/ScenarioCard";
import { SummaryHero } from "../components/SummaryHero";

export function Dashboard() {
  const { data, error, refresh } = useDashboardData();

  // Persist expand/collapse state in sessionStorage
  const [openScenarios, setOpenScenarios] = useState<Map<number, boolean>>(() => {
    try {
      const stored = sessionStorage.getItem("open-scenarios");
      if (stored) {
        const entries = JSON.parse(stored) as Array<[number, boolean]>;
        return new Map(entries);
      }
    } catch {
      // ignore
    }
    return new Map();
  });

  const handleOpenChange = (scenarioId: number, open: boolean) => {
    setOpenScenarios((prev) => {
      const next = new Map(prev);
      next.set(scenarioId, open);
      try {
        sessionStorage.setItem("open-scenarios", JSON.stringify(Array.from(next.entries())));
      } catch {
        // ignore
      }
      return next;
    });
  };

  // Update page title
  useEffect(() => {
    if (data) {
      const failing = data.summary.failedRuns;
      document.title = failing > 0
        ? `(${failing} failing) STL Dashboard`
        : "STL Dashboard";
    }
  }, [data]);

  const metaText = data ? `${data.scenarios.length} scenario${data.scenarios.length !== 1 ? "s" : ""} · updated ${new Date(data.generatedAt).toLocaleTimeString()}` : undefined;

  return (
    <>
      <Header meta={metaText} />
      <main className="main-container">
        {error && (
          <div style={{ color: "var(--red)", padding: "12px", background: "var(--red-bg)", borderRadius: "var(--r)" }}>
            Error: {error}
          </div>
        )}
        {!data && !error && (
          <div style={{ color: "var(--text-dim)", padding: "16px" }}>Loading…</div>
        )}
        {data && (
          <>
            <SummaryHero summary={data.summary} />
            <section id="scenarios">
              {data.scenarios.map((scenario) => (
                <ScenarioCard
                  key={scenario.id}
                  scenario={scenario}
                  initialOpen={openScenarios.get(scenario.id) ?? false}
                  onOpenChange={(open) => handleOpenChange(scenario.id, open)}
                  onDataChanged={refresh}
                />
              ))}
            </section>
          </>
        )}
      </main>
    </>
  );
}
