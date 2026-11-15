import "./styles/readability-boost.css";
import StartupSplash from "./components/StartupSplash/StartupSplash";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./index.css";
import App from "./App.jsx";

createRoot(document.getElementById("root")).render(
  <StrictMode>
    <StartupSplash><App /></StartupSplash>
  </StrictMode>,
);

