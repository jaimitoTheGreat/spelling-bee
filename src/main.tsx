import React from "react";
import ReactDOM from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import App from "./App";
import { AuthProvider } from "./auth/AuthContext";
import { TorneoProvider } from "./context/ToneoContext"; // <-- 1. IMPORTAR
import "./index.css";
import "./styles/kinpaku.css";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 1000 * 60,
      retry: 1,
    },
  },
});

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <TorneoProvider> {/* <-- 2. ENVOLVER A APP */}
          <App />
        </TorneoProvider>
      </AuthProvider>
    </QueryClientProvider>
  </React.StrictMode>
);