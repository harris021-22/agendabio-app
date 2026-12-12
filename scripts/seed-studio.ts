import fs from 'node:fs';
import path from 'node:path';
import admin from 'firebase-admin';
import { DEFAULT_EXPEDIENTE, NICHO_CONFIGS } from '../src/lib/demoPresets';

function loadServiceAccount(): admin.ServiceAccount {
  const customPath =
    process.env.FIREBASE_SERVICE_ACCOUNT_PATH ||
    process.env.GOOGLE_APPLICATION_CREDENTIALS ||
    './service-account.json';

  const resolved = path.resolve(process.cwd(), customPath);
  if (!fs.existsSync(resolved)) {
    throw new Error(
      `Arquivo de Service Account não encontrado em "${resolved}". Defina FIREBASE_SERVICE_ACCOUNT_PATH ou GOOGLE_APPLICATION_CREDENTIALS.`
    );
  }
  return JSON.parse(fs.readFileSync(resolved, 'utf8')) as admin.ServiceAccount;
}

function getTodayBrtISO(): string {
  const brtMs = Date.now() - 3 * 60 * 60 * 1000;
  const brt = new Date(brtMs);
  const y = brt.getUTCFullYear();
  const m = String(brt.getUTCMonth() + 1).padStart(2, '0');
  const d = String(brt.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

async function seed() {
  const serviceAccount = loadServiceAccount();
  if (admin.apps.length === 0) {
    admin.initializeApp({
      credential: admin.credential.cert(serviceAccount),
    });
  }

  const auth = admin.auth();
  const db = admin.firestore();

  const ownerEmail = process.env.SEED_OWNER_EMAIL || 'brenda@studiobrenda.com.br';
  const ownerPassword = process.env.SEED_OWNER_PASSWORD || 'Brenda@2026!';
  const ownerName = process.env.SEED_OWNER_NAME || 'Brenda Cristina';

  let ownerUser: admin.auth.UserRecord;
  try {
    ownerUser = await auth.getUserByEmail(ownerEmail);
    console.log(`Usuário owner já existe no Auth: ${ownerUser.uid}`);
  } catch {
    ownerUser = await auth.createUser({
      email: ownerEmail,
      password: ownerPassword,
      displayName: ownerName,
    });
    console.log(`Usuário owner criado no Auth: ${ownerUser.uid}`);
  }

  const studioId = 'studio-brenda-cristina';
  const preset = NICHO_CONFIGS.cilios;

  await db.doc(`studios/${studioId}`).set(
    {
      nome: preset.nomePadrao,
      slug: studioId,
      dominioProprio: null,
      ownerId: ownerUser.uid,
      nicho: 'cilios',
      bio: preset.bio,
      logoUrl: '',
      cores: preset.cores,
      linksBio: [
        {
          titulo: 'Chamar no WhatsApp',
          url: 'https://wa.me/5511999990000',
          tipo: 'whatsapp',
        },
        {
          titulo: 'Ver trabalhos no Instagram',
          url: 'https://instagram.com',
          tipo: 'instagram',
        },
      ],
      expediente: DEFAULT_EXPEDIENTE,
      intervaloGradeMinutos: 30,
      adminFcmTokens: [],
    },
    { merge: true }
  );

  for (let i = 0; i < preset.servicos.length; i++) {
    const srv = preset.servicos[i];
    await db.doc(`studios/${studioId}/servicos/srv-${i + 1}`).set(srv, { merge: true });
  }

  const hoje = getTodayBrtISO();
  await db.doc(`studios/${studioId}/disponibilidade/${hoje}`).set(
    {
      diaBloqueado: false,
      bloqueios: [],
      ocupados: [],
    },
    { merge: true }
  );

  console.log('\nSeed concluído com sucesso!');
  console.log(`- Studio ID / Slug: ${studioId}`);
  console.log(`- Rota Pública: /${studioId}`);
  console.log(`- Rota Admin:   /${studioId}/admin`);
  console.log(`- Login Admin:  ${ownerEmail} / ${ownerPassword}`);
}

seed().catch((err) => {
  console.error('Erro ao executar seed:', err);
  process.exit(1);
});
