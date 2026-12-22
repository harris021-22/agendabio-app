import type {
  Agendamento,
  DisponibilidadeDia,
  Expediente,
  Servico,
  Studio,
  StudioCores,
  StudioNicho,
} from '../types/domain';

export interface DemoPresetData {
  studio: Studio;
  servicos: Servico[];
  disponibilidadePorDia: Record<string, DisponibilidadeDia>;
  agendamentos: Agendamento[];
}

export const DEFAULT_EXPEDIENTE: Expediente = {
  '0': { ativo: false, inicio: '09:00', fim: '13:00' },
  '1': { ativo: true, inicio: '09:00', fim: '19:00', almocoInicio: '12:00', almocoFim: '13:00' },
  '2': { ativo: true, inicio: '09:00', fim: '19:00', almocoInicio: '12:00', almocoFim: '13:00' },
  '3': { ativo: true, inicio: '09:00', fim: '19:00', almocoInicio: '12:00', almocoFim: '13:00' },
  '4': { ativo: true, inicio: '09:00', fim: '19:00', almocoInicio: '12:00', almocoFim: '13:00' },
  '5': { ativo: true, inicio: '09:00', fim: '19:00', almocoInicio: '12:00', almocoFim: '13:00' },
  '6': { ativo: true, inicio: '09:00', fim: '16:00' },
};

function getBrtDateISO(offsetDays = 0): string {
  const now = new Date();
  // Desloca para America/Sao_Paulo (-03:00) e soma offsetDays
  const brtMs = now.getTime() - 3 * 60 * 60 * 1000 + offsetDays * 24 * 60 * 60 * 1000;
  const brt = new Date(brtMs);
  const y = brt.getUTCFullYear();
  const m = String(brt.getUTCMonth() + 1).padStart(2, '0');
  const d = String(brt.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function brtDateAndTimeToMs(dateStr: string, timeStr: string): number {
  return new Date(`${dateStr}T${timeStr}:00-03:00`).getTime();
}

interface NichoConfig {
  label: string;
  subtitulo: string;
  nomePadrao: string;
  bio: string;
  fotoCapaUrl: string;
  cores: Studio['cores'];
  linksBio: Studio['linksBio'];
  servicos: Array<Omit<Servico, 'id'>>;
}

export const NICHO_CONFIGS: Record<StudioNicho, NichoConfig> = {
  cilios: {
    label: 'Cílios & Sobrancelhas',
    subtitulo: 'Lash & Brow Designer',
    nomePadrao: 'Studio Brenda Cristina',
    bio: 'Cuidando do seu olhar com delicadeza, atenção e técnicas pensadas para realçar sua beleza natural.',
    fotoCapaUrl: '/demo/hero-cilios.jpg',
    cores: {
      primaria: '#7D604E',
      secundaria: '#F3ECE6',
      fundo: '#F8F3EF',
    },
    linksBio: [
      {
        titulo: 'Resultados',
        descricao: 'Veja trabalhos reais, avaliações e inspirações no nosso Instagram.',
        url: 'https://instagram.com',
        tipo: 'instagram',
      },
      {
        titulo: 'Localização',
        descricao: 'Um ambiente acolhedor, sofisticado e preparado para receber você.',
        url: 'https://maps.google.com',
        tipo: 'maps',
      },
      {
        titulo: 'Fale Conosco',
        descricao: 'Tire suas dúvidas ou converse diretamente com nossa equipe no WhatsApp.',
        url: 'https://wa.me/5511999990000',
        tipo: 'whatsapp',
      },
    ],
    servicos: [
      { nome: 'Volume Brasileiro', preco: 160, duracaoMinutos: 90, ativo: true },
      { nome: 'Fio a Fio Clássico', preco: 140, duracaoMinutos: 90, ativo: true },
      { nome: 'Volume Egípcio 3D', preco: 185, duracaoMinutos: 120, ativo: true },
      { nome: 'Manutenção (até 20 dias)', preco: 95, duracaoMinutos: 60, ativo: true },
      { nome: 'Design de Sobrancelhas com Henna', preco: 65, duracaoMinutos: 40, ativo: true },
      { nome: 'Lash Lifting + Hidratação', preco: 130, duracaoMinutos: 60, ativo: true },
    ],
  },
  unhas: {
    label: 'Unhas & Nail Design',
    subtitulo: 'Nail Designer',
    nomePadrao: 'Studio Suelen Bezerra',
    bio: 'Cuidando da sua beleza com delicadeza, atenção e procedimentos pensados para realçar sua autoestima.',
    fotoCapaUrl: '/demo/hero-unhas.jpg',
    cores: {
      primaria: '#856552',
      secundaria: '#F4ECE6',
      fundo: '#F9F4F0',
    },
    linksBio: [
      {
        titulo: 'Resultados',
        descricao: 'Veja resultados, avaliações e conteúdos exclusivos no Instagram.',
        url: 'https://instagram.com',
        tipo: 'instagram',
      },
      {
        titulo: 'Localização',
        descricao: 'Um ambiente acolhedor, sofisticado e pensado para você.',
        url: 'https://maps.google.com',
        tipo: 'maps',
      },
      {
        titulo: 'Fale Conosco',
        descricao: 'Tire suas dúvidas ou fale com nossa equipe pelo WhatsApp.',
        url: 'https://wa.me/5511999990000',
        tipo: 'whatsapp',
      },
    ],
    servicos: [
      { nome: 'Alongamento Fibra de Vidro', preco: 190, duracaoMinutos: 120, ativo: true },
      { nome: 'Manutenção de Fibra', preco: 120, duracaoMinutos: 90, ativo: true },
      { nome: 'Blindagem + Esmaltação em Gel', preco: 95, duracaoMinutos: 60, ativo: true },
      { nome: 'Banho de Gel Natural', preco: 135, duracaoMinutos: 90, ativo: true },
      { nome: 'Pedicure Completa + Spa', preco: 75, duracaoMinutos: 60, ativo: true },
    ],
  },
  barbearia: {
    label: 'Barbearia & Visagismo',
    subtitulo: 'Barbearia & Visagismo',
    nomePadrao: 'Barbearia Oficina 011',
    bio: 'Corte na tesoura e máquina, barba terapia com toalha quente e acabamento preciso no horário marcado.',
    fotoCapaUrl: '/demo/hero-barbearia.jpg',
    cores: {
      primaria: '#1F3B2E',
      secundaria: '#ECEFE9',
      fundo: '#F6F5F0',
    },
    linksBio: [
      {
        titulo: 'Nosso Portfólio',
        descricao: 'Confira cortes, estilos e o dia a dia da barbearia no Instagram.',
        url: 'https://instagram.com',
        tipo: 'instagram',
      },
      {
        titulo: 'Localização',
        descricao: 'Fácil acesso com estacionamento e café especial esperando por você.',
        url: 'https://maps.google.com',
        tipo: 'maps',
      },
      {
        titulo: 'Fale Conosco',
        descricao: 'Chame nossa recepção no WhatsApp para dúvidas ou horários especiais.',
        url: 'https://wa.me/5511999990000',
        tipo: 'whatsapp',
      },
    ],
    servicos: [
      { nome: 'Corte Masculino + Lavagem', preco: 65, duracaoMinutos: 45, ativo: true },
      { nome: 'Combo Corte + Barba Terapia', preco: 105, duracaoMinutos: 60, ativo: true },
      { nome: 'Barba com Toalha Quente', preco: 50, duracaoMinutos: 30, ativo: true },
      { nome: 'Acabamento (Pezinho) + Sobrancelha', preco: 35, duracaoMinutos: 20, ativo: true },
      { nome: 'Hidratação Capilar Express', preco: 45, duracaoMinutos: 30, ativo: true },
    ],
  },
  estetica: {
    label: 'Estética Facial & Corporal',
    subtitulo: 'Estética Avançada',
    nomePadrao: 'Clínica Pele & Forma',
    bio: 'Protocolos personalizados de estética facial e corporal com conforto, precisão e cuidado individual.',
    fotoCapaUrl: '/demo/hero-estetica.jpg',
    cores: {
      primaria: '#28525C',
      secundaria: '#EBF1F3',
      fundo: '#F7F9FA',
    },
    linksBio: [
      {
        titulo: 'Antes e Depois',
        descricao: 'Acompanhe resultados reais e orientações de skincare no Instagram.',
        url: 'https://instagram.com',
        tipo: 'instagram',
      },
      {
        titulo: 'Localização',
        descricao: 'Consultório equipado em ambiente tranquilo para o seu momento de cuidado.',
        url: 'https://maps.google.com',
        tipo: 'maps',
      },
      {
        titulo: 'Fale Conosco',
        descricao: 'Tire dúvidas sobre protocolos ou agende uma avaliação pelo WhatsApp.',
        url: 'https://wa.me/5511999990000',
        tipo: 'whatsapp',
      },
    ],
    servicos: [
      { nome: 'Limpeza de Pele Profunda', preco: 150, duracaoMinutos: 75, ativo: true },
      { nome: 'Drenagem Linfática Corporal', preco: 130, duracaoMinutos: 60, ativo: true },
      { nome: 'Peeling de Diamante + Máscara LED', preco: 170, duracaoMinutos: 60, ativo: true },
      { nome: 'Massagem Modeladora Localizada', preco: 140, duracaoMinutos: 50, ativo: true },
      { nome: 'Avaliação Estética Facial', preco: 60, duracaoMinutos: 30, ativo: true },
    ],
  },
};

export function normalizeNicho(raw: string | null | undefined): StudioNicho {
  const val = (raw || '').toLowerCase().trim();
  if (val === 'cilios' || val === 'unhas' || val === 'barbearia' || val === 'estetica') {
    return val;
  }
  return 'cilios';
}

const GABRIELA_DEMO_SERVICOS: Array<Omit<Servico, 'id'>> = [
  { nome: 'Volume mega Russo', preco: 250, duracaoMinutos: 150, ativo: true },
  { nome: 'Volume Russo', preco: 220, duracaoMinutos: 120, ativo: true },
  { nome: 'Volume Fox', preco: 170, duracaoMinutos: 120, ativo: true },
  { nome: 'Volume Egípcio W', preco: 160, duracaoMinutos: 120, ativo: true },
  { nome: 'Volume Brasileiro', preco: 150, duracaoMinutos: 120, ativo: true },
  { nome: 'Volume Brasileiro fio castanho', preco: 150, duracaoMinutos: 120, ativo: true },
  { nome: 'Lash lifting', preco: 130, duracaoMinutos: 60, ativo: true },
  { nome: 'Brow Lamination', preco: 130, duracaoMinutos: 60, ativo: true },
  { nome: 'Designer simples', preco: 40, duracaoMinutos: 30, ativo: true },
  { nome: 'Designer com henna', preco: 60, duracaoMinutos: 45, ativo: true },
  { nome: 'Designer de sobrancelha masculino', preco: 60, duracaoMinutos: 30, ativo: true },
];

export interface DemoPresetOverrides {
  subtitulo?: string;
  bio?: string;
  ig?: string;
  foto?: string;
}

export function buildDemoPreset(
  nichoRaw?: string | null,
  nomeCustom?: string | null,
  coresCustom?: Partial<StudioCores>,
  overrides?: DemoPresetOverrides
): DemoPresetData {
  const nicho = normalizeNicho(nichoRaw);
  const config = NICHO_CONFIGS[nicho];
  const nome = nomeCustom?.trim() ? nomeCustom.trim() : config.nomePadrao;
  const isGabrielaDemo = nome.toLowerCase().includes('gabriela');
  const studioId = isGabrielaDemo ? 'demo-gabriela' : `demo-${nicho}`;
  const today = getBrtDateISO(0);
  const tomorrow = getBrtDateISO(1);

  const sourceServicos = isGabrielaDemo ? GABRIELA_DEMO_SERVICOS : config.servicos;
  const servicos: Servico[] = sourceServicos.map((s, idx) => ({
    id: `srv-${idx + 1}`,
    ...s,
  }));

  const defaultCores = isGabrielaDemo
    ? { primaria: '#1B1815', secundaria: '#DFC286', fundo: '#F4EDE3' }
    : config.cores;

  const cleanIg = overrides?.ig?.trim().replace(/^@+/, '') || '';
  const linksBio = config.linksBio.map((l) => {
    if (l.tipo === 'instagram' && cleanIg) {
      return {
        ...l,
        descricao: `Veja trabalhos reais, avaliações e novidades em @${cleanIg}.`,
        url: `https://instagram.com/${cleanIg}`,
      };
    }
    return { ...l };
  });

  const studio: Studio = {
    id: studioId,
    nome,
    slug: 'demo',
    dominioProprio: null,
    ownerId: 'demo-admin-uid',
    nicho,
    subtitulo:
      overrides?.subtitulo?.trim() || (isGabrielaDemo ? 'Realce sua Beleza' : config.subtitulo),
    bio:
      overrides?.bio?.trim() ||
      (isGabrielaDemo
        ? 'Atendimento com horário marcado em cílios e sobrancelhas · Cascavel/PR.'
        : config.bio),
    logoUrl: isGabrielaDemo ? '/studios/studiogabrielacordeiro/logo.png' : '',
    fotoCapaUrl:
      overrides?.foto?.trim() ||
      (isGabrielaDemo ? '/studios/studiogabrielacordeiro/capa.jpg' : config.fotoCapaUrl),
    cores: {
      primaria: coresCustom?.primaria || defaultCores.primaria,
      secundaria: coresCustom?.secundaria || defaultCores.secundaria,
      fundo: coresCustom?.fundo || defaultCores.fundo,
    },
    linksBio,
    expediente: JSON.parse(JSON.stringify(DEFAULT_EXPEDIENTE)) as Expediente,
    intervaloGradeMinutos: 30,
    adminFcmTokens: [],
  };

  const s0 = servicos[0];
  const s1 = servicos[1] || servicos[0];

  const agendamentos: Agendamento[] = [
    {
      id: 'demo-ag-1',
      studioId,
      studioNome: nome,
      clienteUid: 'demo-cliente-1',
      clienteNome: 'Mariana Souza',
      clienteWhatsapp: '11988887766',
      servicos: [{ id: s0.id, nome: s0.nome, preco: s0.preco, duracaoMinutos: s0.duracaoMinutos }],
      duracaoTotal: s0.duracaoMinutos,
      valorTotal: s0.preco,
      data: today,
      horaInicio: '10:00',
      horaFim: minutesToHm(10 * 60 + s0.duracaoMinutos),
      timestampInicioMs: brtDateAndTimeToMs(today, '10:00'),
      status: 'confirmado',
      origem: 'app_cliente',
      lembreteDiaEnviado: true,
      lembrete30minEnviado: false,
      criadoEmMs: Date.now() - 86400000,
    },
    {
      id: 'demo-ag-2',
      studioId,
      studioNome: nome,
      clienteUid: null,
      clienteNome: 'Juliana Mendes',
      clienteWhatsapp: '11977776655',
      servicos: [{ id: s1.id, nome: s1.nome, preco: s1.preco, duracaoMinutos: s1.duracaoMinutos }],
      duracaoTotal: s1.duracaoMinutos,
      valorTotal: s1.preco,
      data: today,
      horaInicio: '14:30',
      horaFim: minutesToHm(14 * 60 + 30 + s1.duracaoMinutos),
      timestampInicioMs: brtDateAndTimeToMs(today, '14:30'),
      status: 'confirmado',
      origem: 'encaixe_admin',
      lembreteDiaEnviado: false,
      lembrete30minEnviado: false,
      criadoEmMs: Date.now() - 43200000,
    },
    {
      id: 'demo-ag-3',
      studioId,
      studioNome: nome,
      clienteUid: 'demo-cliente-uid',
      clienteNome: 'Visitante Demonstração',
      clienteWhatsapp: '11999990000',
      servicos: [{ id: s0.id, nome: s0.nome, preco: s0.preco, duracaoMinutos: s0.duracaoMinutos }],
      duracaoTotal: s0.duracaoMinutos,
      valorTotal: s0.preco,
      data: tomorrow,
      horaInicio: '11:00',
      horaFim: minutesToHm(11 * 60 + s0.duracaoMinutos),
      timestampInicioMs: brtDateAndTimeToMs(tomorrow, '11:00'),
      status: 'confirmado',
      origem: 'app_cliente',
      lembreteDiaEnviado: false,
      lembrete30minEnviado: false,
      criadoEmMs: Date.now() - 3600000,
    },
  ];

  const disponibilidadePorDia: Record<string, DisponibilidadeDia> = {
    [today]: {
      diaBloqueado: false,
      bloqueios: [],
      ocupados: [
        {
          agendamentoId: 'demo-ag-1',
          inicio: '10:00',
          fim: minutesToHm(10 * 60 + s0.duracaoMinutos),
        },
        {
          agendamentoId: 'demo-ag-2',
          inicio: '14:30',
          fim: minutesToHm(14 * 60 + 30 + s1.duracaoMinutos),
        },
      ],
    },
    [tomorrow]: {
      diaBloqueado: false,
      bloqueios: [],
      ocupados: [
        {
          agendamentoId: 'demo-ag-3',
          inicio: '11:00',
          fim: minutesToHm(11 * 60 + s0.duracaoMinutos),
        },
      ],
    },
  };

  return {
    studio,
    servicos,
    disponibilidadePorDia,
    agendamentos,
  };
}

function minutesToHm(total: number): string {
  const h = Math.floor(total / 60);
  const m = total % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}
