import { createPublicKey, verify } from 'node:crypto';

/** Discord's signature check: every interaction is signed with the app's Ed25519 key (hex). */
export function discordSigned(key: string | undefined, body: string, sig: string | null, time: string | null) {
  if (!key || !sig || !time || !/^[0-9a-f]{64}$/i.test(key) || !/^[0-9a-f]{128}$/i.test(sig)) return false;
  try {
    const der = Buffer.concat([Buffer.from('302a300506032b6570032100', 'hex'), Buffer.from(key, 'hex')]);
    return verify(null, Buffer.from(time + body), createPublicKey({ key: der, format: 'der', type: 'spki' }), Buffer.from(sig, 'hex'));
  } catch {
    return false;
  }
}
