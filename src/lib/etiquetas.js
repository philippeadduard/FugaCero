// Nombres visibles e íconos de cada categoría del dominio.
import {
  AlertTriangle,
  Ban,
  CheckCircle2,
  CircleDashed,
  CircleHelp,
  Droplet,
  Droplets,
  Gauge,
  Hammer,
  Info,
  Megaphone,
  School,
  ShieldAlert,
  Truck,
  Waves,
  Wrench,
  XCircle,
  Container,
  FlaskConical,
  Clock,
  CalendarClock,
  RotateCcw,
  Newspaper,
} from 'lucide-react';

export const TIPOS = {
  fuga: { nombre: 'Fuga', icono: Droplets, ayuda: 'Agua que sale de una cañería, medidor o la calle' },
  corte: { nombre: 'Corte de agua', icono: Ban, ayuda: 'No sale agua de las llaves' },
  agua_turbia: { nombre: 'Agua turbia', icono: Waves, ayuda: 'Agua café, con tierra o mal olor' },
  baja_presion: { nombre: 'Baja presión', icono: Gauge, ayuda: 'Sale muy poca agua' },
  otro: { nombre: 'Otro problema', icono: CircleHelp, ayuda: 'Tapas rotas, ruidos u otro daño' },
};

export const MAGNITUDES = {
  pequena: { nombre: 'Pequeña', ayuda: 'Gotea o filtra' },
  mediana: { nombre: 'Mediana', ayuda: 'Sale un chorro' },
  grande: { nombre: 'Grande', ayuda: 'Corre agua por la calle' },
};

export const ESTADOS = {
  reportada: { nombre: 'Reportada', icono: CircleDashed, paso: 1 },
  asignada: { nombre: 'Asignada', icono: Wrench, paso: 2 },
  en_reparacion: { nombre: 'En reparación', icono: Hammer, paso: 3 },
  resuelta: { nombre: 'Agua restablecida', icono: CheckCircle2, paso: 4 },
  descartada: { nombre: 'Descartada', icono: XCircle, paso: 0 },
};

export const PRIORIDADES = {
  alta: { nombre: 'Alta' },
  media: { nombre: 'Media' },
  baja: { nombre: 'Baja' },
};

// Estado de calidad del agua (HU5/HU6). Los nombres internos vienen de la API.
export const CALIDAD = {
  ok: { nombre: 'Dentro de norma', clase: 'ok', icono: CheckCircle2 },
  seguro: { nombre: 'Agua segura', clase: 'ok', icono: CheckCircle2 },
  precaucion: { nombre: 'Precaución', clase: 'precaucion', icono: AlertTriangle },
  riesgo: { nombre: 'Riesgo', clase: 'riesgo', icono: ShieldAlert },
  no_seguro: { nombre: 'No segura', clase: 'riesgo', icono: ShieldAlert },
  sin_datos: { nombre: 'Sin medición reciente', clase: 'neutro', icono: CircleHelp },
};

// Nivel de criticidad de una zona (HU7): rampa ordinal de un solo tono.
export const NIVELES = {
  normal: { nombre: 'Normal', clase: 'nivel-0' },
  moderado: { nombre: 'Moderado', clase: 'nivel-1' },
  alto: { nombre: 'Alto', clase: 'nivel-2' },
  critico: { nombre: 'Crítico', clase: 'nivel-3' },
};

export const TIPOS_PUNTO = {
  pilon: { nombre: 'Pilón o grifo comunitario', icono: Droplet },
  estanque: { nombre: 'Estanque', icono: Container },
  camion_aljibe: { nombre: 'Camión aljibe', icono: Truck },
  sede: { nombre: 'Sede o escuela con agua', icono: School },
  muestreo: { nombre: 'Punto de muestreo', icono: FlaskConical },
};

export const TIPOS_AVISO = {
  corte_programado: { nombre: 'Corte programado', icono: CalendarClock },
  corte_imprevisto: { nombre: 'Corte imprevisto', icono: Ban },
  riesgo_calidad: { nombre: 'Riesgo de calidad', icono: ShieldAlert },
  restablecimiento: { nombre: 'Servicio restablecido', icono: RotateCcw },
  informativo: { nombre: 'Informativo', icono: Info },
  resumen_semanal: { nombre: 'Resumen semanal', icono: Newspaper },
};

export const NIVELES_AVISO = {
  info: { nombre: 'Información', icono: Info },
  advertencia: { nombre: 'Advertencia', icono: Clock },
  critico: { nombre: 'Urgente', icono: AlertTriangle },
};

export const ROLES = {
  vecino: 'Vecino',
  operador: 'Operador',
  cuadrilla: 'Cuadrilla',
  municipio: 'Municipio',
};

export const IconoAviso = Megaphone;

export const codigo = (id) => `FC-${String(id).padStart(4, '0')}`;
