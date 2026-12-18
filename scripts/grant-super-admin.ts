import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { cert, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';

function initAdmin() {
  if (getApps().length > 0) return;

  const serviceAccountPath = process.env.FIREBASE_SERVICE_ACCOUNT_PATH || './service-account.json';
  const raw = readFileSync(resolve(serviceAccountPath), 'utf8');
  const serviceAccount = JSON.parse(raw);
  initializeApp({ credential: cert(serviceAccount) });
}

const SUPER_ADMIN_EMAIL = 'andrew.g.h.agh@gmail.com';

async function main() {
  initAdmin();
  const auth = getAuth();

  let userRecord;
  try {
    userRecord = await auth.getUserByEmail(SUPER_ADMIN_EMAIL);
    console.log(`Usuário já existe no Auth: ${userRecord.uid}`);
    if (!userRecord.emailVerified) {
      await auth.updateUser(userRecord.uid, { emailVerified: true });
    }
  } catch {
    const tempPassword = `Adm#${Math.random().toString(36).slice(2, 10)}!26`;
    userRecord = await auth.createUser({
      email: SUPER_ADMIN_EMAIL,
      password: tempPassword,
      displayName: 'Andrew (Super Admin)',
      emailVerified: true,
    });
    console.log(`Usuário Auth criado: ${userRecord.uid} (senha temporária: ${tempPassword})`);
  }

  await auth.setCustomUserClaims(userRecord.uid, {
    ...(userRecord.customClaims || {}),
    superAdmin: true,
  });

  console.log(`Custom claim superAdmin: true aplicada para ${SUPER_ADMIN_EMAIL} (${userRecord.uid}).`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
