import { generateKeyPairSync, type KeyObject, X509Certificate } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import type { LogLine } from '../../../shared/run';
import { authorSubject, certificationRequest, distributorSubject } from '../certificate/csr';
import { toPem } from '../../../shared/x509';
import type { SamsungAccess } from './access';
import { VD_AUTHOR_CA, VD_PUBLIC_CA } from './authorities';
import { issueAuthor, issueDistributor } from './issuer';
import { keptDuids, keptUntil, SAMSUNG_FILES, SAMSUNG_PROFILE } from './profile';

const KEY_BITS = 2048;
const AUTHOR_NAME = 'KROMA';
const PRIVATE = 0o600;
const OWNER_ONLY = 0o700;
const REQUEST = 'CERTIFICATE REQUEST';

export interface KeyPair {
  publicKey: KeyObject;
  privateKey: KeyObject;
}

export interface CertificateOrder {
  access: SamsungAccess;
  duid: string;
  log: LogLine;
  generateKeys?: () => KeyPair;
}

export interface Obtained {
  duids: string[];
  authorUntil: Date;
  distributorUntil: Date;
}

const rsaKeys = (): KeyPair => generateKeyPairSync('rsa', { modulusLength: KEY_BITS });

const pkcs8 = (key: KeyObject) => key.export({ format: 'pem', type: 'pkcs8' });

function issuedFor(pem: string, key: KeyObject, kind: string): X509Certificate {
  const certificate = new X509Certificate(pem);
  if (!certificate.checkPrivateKey(key)) {
    throw new Error(`Samsung answered the ${kind} request with a certificate for another key`);
  }
  return certificate;
}

/**
 * Gets Samsung's two certificates for a set and keeps them for every install.
 * An author certificate still valid is kept as it is, because an update must be
 * signed by the author of what is installed. The distributor is always asked
 * for again, listing this set with every set listed before.
 */
export async function requestCertificates(order: CertificateOrder): Promise<Obtained> {
  const { access, duid, log, generateKeys = rsaKeys } = order;
  if (!access.email) {
    throw new Error('the sign-in named no address for the Samsung account');
  }
  await mkdir(SAMSUNG_PROFILE, { recursive: true, mode: OWNER_ONLY });

  let authorUntil = keptUntil(SAMSUNG_FILES.authorChain);
  if (authorUntil === null || authorUntil <= new Date()) {
    log('asking Samsung for an author certificate');
    const keys = generateKeys();
    const csr = certificationRequest({ subject: authorSubject(AUTHOR_NAME), ...keys });
    const pem = await issueAuthor(access, toPem(csr, REQUEST));
    authorUntil = new Date(issuedFor(pem, keys.privateKey, 'author').validTo);
    await writeFile(SAMSUNG_FILES.authorKey, pkcs8(keys.privateKey), { mode: PRIVATE });
    await writeFile(SAMSUNG_FILES.authorChain, `${pem}${VD_AUTHOR_CA}`);
  }

  const duids = [...new Set([...keptDuids(), duid])];
  log(`asking Samsung for a distributor certificate for ${duids.join(', ')}`);
  const keys = generateKeys();
  const uris = ['URN:tizen:packageid=', ...duids.map((id) => `URN:tizen:deviceid=${id}`)];
  const csr = certificationRequest({ subject: distributorSubject(access.email), ...keys, uris });
  const issued = await issueDistributor(access, toPem(csr, REQUEST));
  const leaf = issuedFor(issued.certificate, keys.privateKey, 'distributor');
  await writeFile(SAMSUNG_FILES.distributorKey, pkcs8(keys.privateKey), { mode: PRIVATE });
  await writeFile(SAMSUNG_FILES.distributorChain, `${issued.certificate}${VD_PUBLIC_CA}`);
  await writeFile(SAMSUNG_FILES.deviceProfile, issued.deviceProfile);

  return { duids, authorUntil, distributorUntil: new Date(leaf.validTo) };
}
