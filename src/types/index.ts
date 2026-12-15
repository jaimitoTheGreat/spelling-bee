export type Rol = "organizador" | "juez";

export interface Usuario {
  id: string;
  email?: string;
  nombre: string;
  rol: Rol;
  torneo_id?: string;
}

export type NivelDificultad = 'Fácil' | 'Media' | 'Difícil';
export type EstadoParticipante = 'activo' | 'clasificado' | 'eliminado' | 'desempate';

export interface Juez {
  id: string;
  nombre: string;
  estado: "activo" | "inactivo";
  codigo: string;
  torneo_id?: string; // <-- Agregar
}

export interface Participante {
  id: string;
  nombre: string;
  institucion: string;
  nivel_academico: string;
  estado: EstadoParticipante;
  orden_participacion: number;
  created_at: string;
  torneo_id?: string; // <-- Agregar
}

export interface Palabra {
  id: string;
  palabra: string;
  ipa: string;
  nivel_mcer: NivelDificultad;
  audio_url: string | null;
  usado: boolean;
  created_at: string;
  torneo_id?: string; // <-- Agregar
}

// En Evaluacion también:
export interface Evaluacion {
  id: string;
  juez_id: string;
  participante_id: string;
  palabra_id: string;
  criterios: Record<string, number>;
  enviado: boolean;
  torneo_id?: string; // <-- Agregar
  ronda_actual?: number;
  muerte_subita_intento?: number | null;
}

export interface EstadoConcurso {
  participante_actual_id: string | null;
  palabra_actual_id: string | null;
  votacion_abierta: boolean;
  tipo_ronda: 'regular' | 'muerte_subita';
  ronda_actual: number;
  updated_at: string;
  // Nuevos campos del Sprint V:
  total_rondas: number | null;
  secuencia_resultados: string[];
  indice_secuencia: number;
  cantidad_eliminados?: number;
  mostrando_resultados: boolean;
  muerte_subita_intento?: number;
}

export const CRITERIOS = [
  ["deletreo", "Deletreo y ortografía"],
  ["pronunciacion", "Pronunciación"],
  ["fluidez", "Fluidez y ritmo"],
] as const;

export interface RespuestaCreacionJuez {
  juez: Juez;
  codigo: string;
}