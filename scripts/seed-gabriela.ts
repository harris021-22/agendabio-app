import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { cert, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';

function initAdmin() {
  if (getApps().length > 0) return;

  const serviceAccountPath = process.env.FIREBASE_SERVICE_ACCOUNT_PATH || './service-account.json';
  const raw = readFileSync(resolve(serviceAccountPath), 'utf8');
  const serviceAccount = JSON.parse(raw);
  initializeApp({ credential: cert(serviceAccount) });
}

const GABRIELA_EMAIL = 'gabrielacordeiro0608@gmail.com';
const STUDIO_ID = 'studiogabrielacordeiro';

const SERVICOS = [
  { id: 'volume-mega-russo', nome: 'Volume mega Russo', preco: 250, duracaoMinutos: 150, ativo: true },
  { id: 'volume-russo', nome: 'Volume Russo', preco: 220, duracaoMinutos: 120, ativo: true },
  { id: 'volume-fox', nome: 'Volume Fox', preco: 170, duracaoMinutos: 120, ativo: true },
  { id: 'volume-egipcio-w', nome: 'Volume Egípcio W', preco: 160, duracaoMinutos: 120, ativo: true },
  { id: 'volume-brasileiro', nome: 'Volume Brasileiro', preco: 150, duracaoMinutos: 120, ativo: true },
  { id: 'volume-brasileiro-castanho', nome: 'Volume Brasileiro fio castanho', preco: 150, duracaoMinutos: 120, ativo: true },
  { id: 'lash-lifting', nome: 'Lash lifting', preco: 130, duracaoMinutos: 60, ativo: true },
  { id: 'brow-lamination', nome: 'Brow Lamination', preco: 130, duracaoMinutos: 60, ativo: true },
  { id: 'designer-simples', nome: 'Designer simples', preco: 40, duracaoMinutos: 30, ativo: true },
  { id: 'designer-henna', nome: 'Designer com henna', preco: 60, duracaoMinutos: 45, ativo: true },
  { id: 'designer-masculino', nome: 'Designer de sobrancelha masculino', preco: 60, duracaoMinutos: 30, ativo: true },
];

async function main() {
  initAdmin();
  const auth = getAuth();
  const db = getFirestore();

  let userRecord;
  try {
    userRecord = await auth.getUserByEmail(GABRIELA_EMAIL);
    console.log(`Usuário Auth já existe: ${userRecord.uid}`);
  } catch {
    const tempPassword = `Gabs#${Math.random().toString(36).slice(2, 10)}!26`;
    userRecord = await auth.createUser({
      email: GABRIELA_EMAIL,
      password: tempPassword,
      displayName: 'Gabriela Cordeiro',
      emailVerified: true,
    });
    console.log(`Usuário Auth criado: ${userRecord.uid} (senha temporária: ${tempPassword})`);
  }

  const studioRef = db.collection('studios').doc(STUDIO_ID);
  await studioRef.set(
    {
      nome: 'Studio Gabriela Cordeiro',
      slug: STUDIO_ID,
      dominioProprio: null,
      ownerId: userRecord.uid,
      nicho: 'cilios',
      subtitulo: 'Realce sua Beleza',
      bio: 'Atendimento com horário marcado em cílios e sobrancelhas · Cascavel/PR.',
      logoUrl: '/studios/studiogabrielacordeiro/logo.png',
      fotoCapaUrl: '/studios/studiogabrielacordeiro/capa.jpg',
      cores: {
        primaria: '#1B1815',
        secundaria: '#DFC286',
        fundo: '#F4EDE3',
      },
      linksBio: [
        {
          titulo: 'Resultados',
          descricao: 'Acompanhe resultados e novidades no Instagram @gabs_cordeiroo.',
          url: 'https://instagram.com/gabs_cordeiroo',
          tipo: 'instagram',
        },
        {
          titulo: 'Localização',
          descricao: 'Rua Helena Gurgacz, 196 · Esmeralda, Cascavel/PR',
          url: 'https://maps.google.com/?q=Rua+Helena+Gurgacz,+196,+Esmeralda,+Cascavel+PR,+85806-775,+Brasil',
          tipo: 'maps',
        },
        {
          titulo: 'Fale Conosco',
          descricao: 'Tire suas dúvidas ou fale diretamente pelo WhatsApp.',
          url: 'https://wa.me/554599285113',
          tipo: 'whatsapp',
        },
      ],
      regras: [
        'Sinal de confirmação obrigatório no agendamento (descontado do valor total; não estornado em caso de desistência).',
        'Não realizamos troca de horário após a confirmação.',
        'Tolerância máxima de atraso: 15 minutos.',
        'Preferência por atendimento sem acompanhante.',
      ],
      expediente: {
        '0': { ativo: false, inicio: '09:00', fim: '18:00' },
        '1': { ativo: true, inicio: '09:00', fim: '19:00', almocoInicio: '12:00', almocoFim: '13:30' },
        '2': { ativo: true, inicio: '09:00', fim: '19:00', almocoInicio: '12:00', almocoFim: '13:30' },
        '3': { ativo: true, inicio: '09:00', fim: '19:00', almocoInicio: '12:00', almocoFim: '13:30' },
        '4': { ativo: true, inicio: '09:00', fim: '19:00', almocoInicio: '12:00', almocoFim: '13:30' },
        '5': { ativo: true, inicio: '09:00', fim: '19:00', almocoInicio: '12:00', almocoFim: '13:30' },
        '6': { ativo: true, inicio: '09:00', fim: '17:00' },
      },
      intervaloGradeMinutos: 30,
      adminFcmTokens: [],
    },
    { merge: true }
  );

  for (const srv of SERVICOS) {
    const { id, ...data } = srv;
    await studioRef.collection('servicos').doc(id).set(data, { merge: true });
  }

  console.log(`Seed concluído para studios/${STUDIO_ID} (${SERVICOS.length} serviços).`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
