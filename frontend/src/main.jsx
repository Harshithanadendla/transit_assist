import React from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import "leaflet/dist/leaflet.css";
import "./styles.css";
import App from "./App";
import { A11yProvider, AuthProvider, JourneyProvider } from "./lib/context";
import { VoiceProvider } from "./lib/voice";

createRoot(document.getElementById("root")).render(
  <BrowserRouter>
    <A11yProvider><AuthProvider><JourneyProvider><VoiceProvider><App /></VoiceProvider></JourneyProvider></AuthProvider></A11yProvider>
  </BrowserRouter>
);
