
import { createRoot } from "react-dom/client";
import App from "./App.tsx";
import { InstallAppPrompt } from "./components/InstallAppPrompt";
import "./index.css";

createRoot(document.getElementById("root")!).render(
  <>
    <App />
    <InstallAppPrompt />
  </>,
);

// Installable app (PWA): register the service worker in production builds only.
if (import.meta.env.PROD && "serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("/sw.js").catch(() => {
      /* the site works the same without it */
    });
  });
}
