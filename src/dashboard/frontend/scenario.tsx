import { createRoot } from "react-dom/client";
import { ScenarioDetail } from "./pages/ScenarioDetail";

const rootEl = document.getElementById("root");
if (rootEl) {
  createRoot(rootEl).render(<ScenarioDetail />);
}
