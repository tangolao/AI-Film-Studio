import { StrictMode } from "react";
import { createRoot } from "react-dom/client";

import "./styles/tokens.css";
import "./index.css";
import "./styles/controls.css";
import "./styles/panels.css";
import "./styles/overlays.css";
import "./styles/assets.css";
import "./styles/materials.css";
import "./styles/lighting.css";
import "./styles/cinema.css";
import "./styles/timeline.css";

import App from "./App.tsx";
import { createIndexedDbAssetStorage } from "./assets/indexedDbAssetStorage";
import { startLibrary } from "./assets/library";
import { createIndexedDbStorage } from "./project/indexedDbStorage";
import { startSession } from "./project/session";

// The project describes its models with the library, so it comes first.
await startLibrary(createIndexedDbAssetStorage());
// Open the last project first, so the studio never shows the wrong scene.
await startSession(createIndexedDbStorage());

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
