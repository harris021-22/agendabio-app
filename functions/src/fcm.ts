import * as admin from 'firebase-admin';
import { FieldValue } from 'firebase-admin/firestore';

interface SendPushOptions {
  tokens: string[];
  title: string;
  body: string;
  url: string;
  /** Referência do documento para limpar tokens inválidos */
  cleanupTarget: {
    docPath: string;
    fieldName: 'adminFcmTokens' | 'fcmTokens';
  };
}

const INVALID_TOKEN_CODES = new Set([
  'messaging/registration-token-not-registered',
  'messaging/invalid-registration-token',
]);

export async function sendPushAndCleanTokens(options: SendPushOptions): Promise<void> {
  const uniqueTokens = Array.from(new Set(options.tokens.filter(Boolean)));
  if (uniqueTokens.length === 0) return;

  const response = await admin.messaging().sendEachForMulticast({
    tokens: uniqueTokens,
    notification: {
      title: options.title,
      body: options.body,
    },
    data: {
      url: options.url,
    },
    webpush: {
      fcmOptions: {
        link: options.url,
      },
    },
  });

  const invalidTokens: string[] = [];
  response.responses.forEach((res, idx) => {
    if (!res.success && res.error && INVALID_TOKEN_CODES.has(res.error.code)) {
      invalidTokens.push(uniqueTokens[idx]);
    }
  });

  if (invalidTokens.length > 0) {
    await admin
      .firestore()
      .doc(options.cleanupTarget.docPath)
      .update({
        [options.cleanupTarget.fieldName]: FieldValue.arrayRemove(...invalidTokens),
      })
      .catch(() => {
        // Ignora se documento tiver sido removido
      });
  }
}
