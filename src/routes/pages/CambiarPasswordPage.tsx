import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useNavigate } from "react-router";
import { Lock } from "lucide-react";
import { useAuth } from "../../auth/AuthContext";
import { nuevaPasswordSchema, type NuevaPasswordForm } from "../../schemas/auth";

export function CambiarPasswordPage() {
  const { cambiarPassword } = useAuth();
  const navigate = useNavigate();
  const [errorMsg, setErrorMsg] = useState("");
  const [exito, setExito] = useState(false);
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm<NuevaPasswordForm>({
    resolver: zodResolver(nuevaPasswordSchema),
  });

  const onSubmit = async ({ password }: NuevaPasswordForm) => {
    setErrorMsg("");
    const error = await cambiarPassword(password);
    if (error) setErrorMsg(error);
    else setExito(true);
  };

  return (
    <div className="max-w-lg mx-auto space-y-6 animate-fade-in">
      <div className="flex items-start gap-4">
        <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg border border-[var(--rule-gold)] bg-[var(--raised)] text-[var(--gold)]">
          <Lock size={22} aria-hidden="true" />
        </div>
        <div>
          <p className="sb-mono text-[var(--gold)] mb-1">SEGURIDAD DE LA CUENTA</p>
          <h1 className="sb-display text-3xl text-[var(--champagne)]">Cambiar contraseña</h1>
          <p className="sb-mono text-[var(--faint)] mt-1">Actualiza tu contraseña como organizador</p>
        </div>
      </div>

      {exito ? (
        <div className="sb-panel p-6 space-y-4" role="status">
          <p className="text-[var(--patina)]">La contraseña se cambió correctamente.</p>
          <button type="button" className="sb-btn sb-btn-primary" onClick={() => navigate("/torneos")}>Volver a concursos</button>
        </div>
      ) : (
        <form onSubmit={handleSubmit(onSubmit)} className="sb-panel p-6 space-y-4">
          <div>
            <label htmlFor="password-modificar" className="sb-mono sb-faint block mb-2">Nueva contraseña</label>
            <div className="relative">
              <Lock className="absolute left-3 top-3 text-[var(--faint)]" size={18} />
              <input id="password-modificar" type="password" {...register("password")} className="sb-input w-full pl-10" style={{ paddingLeft: "2.5rem" }} />
            </div>
            {errors.password && <p role="alert" className="text-xs text-[var(--vermilion)] mt-1">{errors.password.message}</p>}
          </div>
          <div>
            <label htmlFor="password-modificar-confirmar" className="sb-mono sb-faint block mb-2">Confirmar contraseña</label>
            <input id="password-modificar-confirmar" type="password" {...register("confirmarPassword")} className="sb-input w-full" />
            {errors.confirmarPassword && <p role="alert" className="text-xs text-[var(--vermilion)] mt-1">{errors.confirmarPassword.message}</p>}
          </div>
          {errorMsg && <p role="alert" className="text-sm text-[var(--vermilion)]">{errorMsg}</p>}
          <button type="submit" disabled={isSubmitting} className="sb-btn sb-btn-primary w-full">
            {isSubmitting ? "Guardando..." : "Cambiar contraseña"}
          </button>
        </form>
      )}
    </div>
  );
}
