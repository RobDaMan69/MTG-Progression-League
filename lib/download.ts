import type { Pack } from './packs';

/** Save packs as a backup file in the prototype's format (no database ids). */
export function downloadBackup(packs: Pack[], filename = 'packs.json') {
  const plain = packs.map(({ id, count, master, ...rest }) => rest);
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify(plain, null, 1)], { type: 'application/json' }));
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
