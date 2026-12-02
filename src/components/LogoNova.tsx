import logoNova from "../assets/CLogo.png"; // <-- Asegúrate de que la ruta sea correcta

export function LogoNova({
  size = "md",
  vertical = false,
  lightText = false,
}: {
  size?: "sm" | "md" | "lg" | "xl";
  vertical?: boolean;
  lightText?: boolean;
}) {
  // Definimos los tamaños de letra y del logo según el lugar donde se use
  const textSizes = {
    sm: { title: "text-sm", subtitle: "text-[9px]" },
    md: { title: "text-xl", subtitle: "text-xs" },
    lg: { title: "text-3xl", subtitle: "text-sm" },
    xl: { title: "text-5xl md:text-6xl", subtitle: "text-lg md:text-xl" },
  };
  
  const logoSizes = {
    sm: "h-8",
    md: "h-16",    // Un poco más grande para el header
    lg: "h-24",
    xl: "h-32 md:h-40",
  };

  return (
    <div className={`flex ${vertical ? "flex-col items-center text-center" : "flex-row items-center text-left"} gap-4`}>
      <img 
        src={logoNova} 
        alt="Nova Universitas" 
        className={`${logoSizes[size]} w-auto object-contain`} 
      />
      <div>
        <h1 className={`sb-wordmark ${textSizes[size].title} ${lightText ? "text-[#f7f5f2]" : "text-[var(--champagne)]"} leading-tight`}>
          Spelling Bee
        </h1>
        <p className={`${textSizes[size].subtitle} text-[var(--gold)] tracking-widest uppercase font-bold`}>
          Centro de Lenguas
        </p>
      </div>
    </div>
  );
}