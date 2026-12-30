import React from "react";
import ReactDOM from "react-dom/client";
import "./pagina.css";
import { ErrorBoundary } from "../components/ErrorBoundary.jsx";
import { AuthProvider } from "../lib/auth.jsx";
import Pagina from "./Pagina.jsx";

ReactDOM.createRoot(document.getElementById("cra-root")).render(
  <ErrorBoundary><AuthProvider subito><Pagina /></AuthProvider></ErrorBoundary>
);
