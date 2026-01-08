import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import "./index.css";     // Tailwind CSS
import "./firebase";      // Firebase setup (ensure firebase.js exists)

const rootElement = document.getElementById("root");

if (!rootElement) {
  throw new Error("❌ Root element not found in index.html");
}

const root = ReactDOM.createRoot(rootElement);

root.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
