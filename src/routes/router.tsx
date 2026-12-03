import { createBrowserRouter, Navigate } from "react-router";
import { ProtectedRoute } from "../auth/ProtectedRoute";
import { AppLayout } from "./AppLayout";
import { LoginPage } from "./pages/LoginPage";
import { AccesoJuezPage } from "./pages/AccesoJuezPage";
import { DashboardPage } from "./pages/DashboardPage";
import { JuecesPage } from "./pages/JuecesPage";
import { ParticipantesPage } from "./pages/ParticipantesPage";
import { VocabularioPage } from "./pages/VocabularioPage";
import { PanelJuezPage } from "./pages/PanelJuezPage";
import { AyudaPage } from "./pages/AyudaPage";
import { ProyeccionPage } from "./pages/ProyeccionPage";
import { TorneosPage } from "./pages/TorneosPage";
import { RegistroPage } from "./pages/RegistroPage";
import { ConfirmarRegistroPage } from "./pages/ConfirmarRegistroPage";
import { RecuperarPasswordPage } from "./pages/RecuperarPasswordPage";
import { RestablecerPasswordPage } from "./pages/RestablecerPasswordPage";
import { CambiarPasswordPage } from "./pages/CambiarPasswordPage";

export const router = createBrowserRouter([
  { path: "/login", element: <LoginPage /> },
  { path: "/registro", element: <RegistroPage /> },
  { path: "/confirmar-registro", element: <ConfirmarRegistroPage /> },
  { path: "/recuperar-password", element: <RecuperarPasswordPage /> },
  { path: "/restablecer-password", element: <RestablecerPasswordPage /> },
  { path: "/acceso-juez", element: <AccesoJuezPage /> },
  { path: "/proyeccion", element: <ProyeccionPage /> },
  
  {
    element: <ProtectedRoute roles={["organizador"]} />,
    children: [
      // 🔴 TORNEOS ESTÁ AQUÍ AFUERA, SIN EL LAYOUT
      { path: "/torneos", element: <TorneosPage /> },
      
      // 🔴 LAS DEMÁS VISTAS SÍ TIENEN EL LAYOUT (BARRA LATERAL)
      {
        element: <AppLayout />,
        children: [
          { path: "/dashboard", element: <DashboardPage /> },
          { path: "/jueces", element: <JuecesPage /> },
          { path: "/participantes", element: <ParticipantesPage /> },
          { path: "/vocabulario", element: <VocabularioPage /> },
          { path: "/ayuda", element: <AyudaPage /> },
          { path: "/cambiar-password", element: <CambiarPasswordPage /> },
        ],
      },
    ],
  },
  
  {
    element: <ProtectedRoute roles={["juez"]} />,
    children: [{ path: "/juez", element: <PanelJuezPage /> }],
  },
  
  { path: "/", element: <Navigate to="/login" replace /> },
  { path: "*", element: <Navigate to="/login" replace /> },
]);