import { createRoot } from "react-dom/client";
import { Dashboard } from "./pages/Dashboard";

const rootEl = document.getElementById("root");
if (rootEl) {
  createRoot(rootEl).render(<Dashboard />);
}
