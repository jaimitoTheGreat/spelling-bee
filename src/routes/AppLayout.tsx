import { Outlet, NavLink, useNavigate } from "react-router";
import { useAuth } from "../auth/AuthContext";
import { useTorneo } from "../context/ToneoContext";
import { useState } from "react";
import { LogoNova } from "../components/LogoNova";
import { ArrowRightLeft, HelpCircle, Trophy, Lock, LogOut } from "lucide-react";

export function AppLayout() {
  const { user, logout } = useAuth();
  const { torneoActual } = useTorneo();
  const navigate = useNavigate();
  const [menuAbierto, setMenuAbierto] = useState(false);

  const handleLogout = async () => {
    await logout();
    navigate("/login");
  };

  const linkClass = ({ isActive }: { isActive: boolean }) =>
    `block px-4 py-2 rounded-md transition-colors text-sm font-medium ${
      isActive
        ? "bg-[var(--gold)] text-[var(--ink)] border-l-4 border-[var(--ink)]"
        : "text-[var(--champagne)] hover:bg-[var(--graphite)]"
    }`;

  return (
    <div className="flex min-h-screen flex-col bg-[var(--lacquer)]">
      {/* Cabecera Institucional */}
      <header className="flex items-center justify-between border-b border-[var(--rule)] bg-[var(--raised)] px-6 py-4 shadow-sm sticky top-0 z-50 animate-slide-down">
        <div className="flex items-center gap-4">
          <button
            className="md:hidden p-2 text-[var(--champagne)]"
            onClick={() => setMenuAbierto(!menuAbierto)}
            aria-label={menuAbierto ? "Cerrar menú de navegación" : "Abrir menú de navegación"}
            aria-expanded={menuAbierto}
            aria-controls="menu-principal"
          >
            ☰
          </button>
          <LogoNova size="md" />
        </div>

        <div className="flex items-center gap-4">
          {/* BOTÓN CLARO PARA CAMBIAR DE EDICIÓN */}
          <button 
            onClick={() => navigate("/torneos")}
            className="sb-btn sb-btn-secondary sb-btn-sm flex items-center gap-2"
            title="Cambiar edición del torneo"
          >
            <ArrowRightLeft size={16} /> 
            <span className="hidden sm:inline">Cambiar edición</span>
          </button>

          <span className="text-xs text-[var(--muted)] hidden md:block">
            {user?.nombre} ({user?.rol})
          </span>
          <button
            onClick={handleLogout}
            className="sb-btn sb-btn-sm flex items-center gap-2 border border-[var(--vermilion)] text-[var(--vermilion)] hover:bg-[var(--vermilion)]/10"
            aria-label="Cerrar sesión"
          >
            <LogOut size={16} aria-hidden="true" />
            Cerrar sesión
          </button>
        </div>
      </header>

      <div className="flex flex-1 relative">
        {/* Menú Lateral */}
        <aside
          id="menu-principal"
          className={`
            absolute md:static top-0 left-0 h-full w-64 bg-[var(--deep)] border-r border-[var(--rule)] p-4 z-10
            transition-transform duration-300 flex flex-col
            ${menuAbierto ? "translate-x-0" : "-translate-x-full md:translate-x-0"}
          `}
        >
          {/* INDICADOR DEL TORNEO ACTUAL EN EL MENÚ LATERAL */}
          {torneoActual && (
            <div className="mb-6 px-2 pb-4 border-b border-[var(--rule)] animate-fade-in">
              <p className="sb-mono text-[var(--faint)] mb-2 flex items-center gap-1">
                <Trophy size={12} /> Edición Actual
              </p>
              <div className="bg-[var(--raised)] p-3 rounded-lg border border-[var(--rule-gold)] shadow-sm">
                <p className="text-sm font-bold text-[var(--champagne)] leading-tight">
                  {torneoActual.nombre}
                </p>
                <p className="text-xs text-[var(--gold)] font-mono mt-1">
                  Año {torneoActual.anio}
                </p>
              </div>
            </div>
          )}

          <nav className="space-y-2 flex-1">
            <p className="sb-mono text-[var(--faint)] px-4 mb-2">Navegación</p>
            
            {user?.rol === "organizador" && (
              <>
                <NavLink to="/dashboard" className={linkClass} onClick={() => setMenuAbierto(false)}>
                  Dashboard
                </NavLink>
                <NavLink to="/jueces" className={linkClass} onClick={() => setMenuAbierto(false)}>
                  Gestión de Jueces
                </NavLink>
                <NavLink to="/participantes" className={linkClass} onClick={() => setMenuAbierto(false)}>
                  Participantes
                </NavLink>
                <NavLink to="/vocabulario" className={linkClass} onClick={() => setMenuAbierto(false)}>
                  Vocabulario
                </NavLink>
              </>
            )}

            {user?.rol === "juez" && (
              <NavLink to="/juez" className={linkClass} onClick={() => setMenuAbierto(false)}>
                Panel de Evaluación
              </NavLink>
            )}
          </nav>

          <div className="mt-auto pt-4 border-t border-[var(--rule)]">
            <NavLink
              to="/cambiar-password"
              className={(link) => `${linkClass(link)} flex items-center gap-2`}
              onClick={() => setMenuAbierto(false)}
            >
              <Lock size={18} />
              Cambiar contraseña
            </NavLink>
            <NavLink
              to="/ayuda"
              className={(link) => `${linkClass(link)} flex items-center gap-2`}
              onClick={() => setMenuAbierto(false)}
            >
              <HelpCircle size={18} />
              Ayuda y Soporte
            </NavLink>
          </div>
        </aside>

        {/* Capa oscura para móvil cuando el menú está abierto */}
        {menuAbierto && (
          <div
            className="fixed inset-0 bg-black/50 z-0 md:hidden"
            onClick={() => setMenuAbierto(false)}
          />
        )}

        {/* Contenido Principal */}
        <main className="flex-1 p-6 md:p-8 overflow-x-hidden">
          <Outlet />
        </main>
      </div>
    </div>
  );
}