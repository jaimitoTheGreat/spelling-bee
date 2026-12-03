import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useNavigate, Link } from "react-router";
import { loginSchema, type LoginForm } from "../../schemas/auth";
import { useAuth } from "../../auth/AuthContext";
import { useState } from "react";
import { LogoNova } from "../../components/LogoNova";
import { Mail, Lock, ArrowRight } from "lucide-react";

export function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [errorMsg, setErrorMsg] = useState("");

  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm<LoginForm>({
    resolver: zodResolver(loginSchema),
  });

  const onSubmit = async (data: LoginForm) => {
    setErrorMsg("");
    const error = await login(data.email, data.password);
    if (error) {
      setErrorMsg(error);
    } else {
      navigate("/torneos");
    }
  };

  return (
    <div className="relative flex min-h-screen flex-col items-center justify-center p-6 overflow-hidden bg-[var(--lacquer)]">
      
      {/* Fondo decorativo animado (Burbujas doradas y verdigris) */}
      <div className="absolute top-[-10%] left-[-10%] w-[40vw] h-[40vw] rounded-full bg-[var(--gold)] opacity-[0.03] blur-3xl animate-float" />
      <div className="absolute bottom-[-10%] right-[-10%] w-[30vw] h-[30vw] rounded-full bg-[var(--patina)] opacity-[0.03] blur-3xl animate-float delay-300" />

      <div className="w-full max-w-md space-y-8 z-10 animate-slide-up">
        
        {/* Logo animado */}
        <div className="flex justify-center animate-scale-in">
          <LogoNova size="lg" vertical={true} />
        </div>

        <div className="text-center delay-100 animate-fade-in opacity-0">
          <h2 className="sb-display text-3xl text-[var(--champagne)]">Acceso Organizador</h2>
          <p className="sb-mono text-[var(--faint)] mt-2">Ingresa tus credenciales institucionales</p>
        </div>

        <form onSubmit={handleSubmit(onSubmit)} className="sb-panel p-8 space-y-5 delay-200 animate-slide-up opacity-0 bg-[var(--raised)]/80 backdrop-blur-sm border border-[var(--rule-gold)]/30 shadow-xl">
          
          <div className="relative group">
            <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-[var(--faint)] group-focus-within:text-[var(--gold)] transition-colors">
              <Mail size={20} />
            </div>
            <label htmlFor="login-email" className="sr-only">Correo institucional</label>
            <input
              id="login-email"
              type="email"
              {...register("email")}
              aria-invalid={Boolean(errors.email)}
              aria-describedby={errors.email ? "login-email-error" : undefined}
              className="sb-input pl-10 w-full bg-[var(--raised)]"
              style={{ paddingLeft:"2.5rem" }}
              placeholder="Correo institucional"
            />
            {errors.email && <p id="login-email-error" role="alert" className="text-xs text-[var(--vermilion)] mt-1 animate-fade-in">{errors.email.message}</p>}
          </div>

          <div className="relative group">
            <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-[var(--faint)] group-focus-within:text-[var(--gold)] transition-colors">
              <Lock size={20} />
            </div>
            <label htmlFor="login-password" className="sr-only">Contraseña</label>
            <input
              id="login-password"
              type="password"
              {...register("password")}
              aria-invalid={Boolean(errors.password)}
              aria-describedby={errors.password ? "login-password-error" : undefined}
              className="sb-input pl-10 w-full bg-[var(--raised)]"
              style={{ paddingLeft: "2.5rem"}}
              placeholder="Contraseña"
            />
            {errors.password && <p id="login-password-error" role="alert" className="text-xs text-[var(--vermilion)] mt-1 animate-fade-in">{errors.password.message}</p>}
          </div>

          {errorMsg && (
            <div role="alert" className="bg-[var(--vermilion)]/10 border border-[var(--vermilion)]/50 p-3 rounded text-sm text-[var(--vermilion)] text-center animate-slide-down">
              {errorMsg}
            </div>
          )}

          <button 
            type="submit" 
            disabled={isSubmitting} 
            className="sb-btn sb-btn-primary w-full h-12 text-base group relative overflow-hidden"
          >
            <span className="relative z-10 flex items-center gap-2">
              {isSubmitting ? "Iniciando sesión..." : "Iniciar sesión"}
              {!isSubmitting && <ArrowRight size={18} className="group-hover:translate-x-1 transition-transform" />}
            </span>
          </button>
        </form>

        <div className="text-center delay-300 animate-fade-in opacity-0">
          <div className="space-y-3">
            <Link to="/recuperar-password" className="sb-link text-sm block hover:text-[var(--gold)]">
              ¿Olvidaste tu contraseña?
            </Link>
            <Link to="/registro" className="sb-link text-sm block hover:text-[var(--gold)]">
              Crear una cuenta organizadora
            </Link>
            <Link to="/acceso-juez" className="sb-link text-sm flex items-center justify-center gap-2 hover:text-[var(--gold)]">
              ¿Eres juez? Accede con tu código
              <ArrowRight size={14} />
            </Link>
          </div>
        </div>

      </div>
    </div>
  );
}