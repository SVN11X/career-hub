import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import "./index.css";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 10_000,
      // Shows what another device changed when the owner comes back to this one.
      refetchOnWindowFocus: true,
      // The service worker answers without signal, so a query must still run.
      networkMode: "always",
    },
    mutations: {
      // The default waits for the signal and then saves, over what another device changed.
      networkMode: "always",
    },
  },
});

const rootEl = document.getElementById("root");
if (!rootEl) {
  throw new Error("No se encontró el contenedor #root.");
}

createRoot(rootEl).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <App />
    </QueryClientProvider>
  </StrictMode>,
);
