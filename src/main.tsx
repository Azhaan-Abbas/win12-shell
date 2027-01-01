import React from "react";
import ReactDOM from "react-dom/client";
import "./design-system/tokens.css";
import "./design-system/glass.css";
import { WallpaperApp } from "./windows/wallpaper/WallpaperApp";

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <WallpaperApp />
  </React.StrictMode>
);
