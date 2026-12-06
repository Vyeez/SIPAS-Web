export const MIN_ENTRY_YEAR = 1900;
export const currentEntryYear = () => new Date().getUTCFullYear();
export const NIM_PATTERN = '[0-9]{6,20}';
export const NIP_PATTERN = '[0-9]{18}';

export function identityFromFields(role, fields) {
  const name = fields.name.trim();
  if (!name || name.length > 120) throw new Error('Isi nama lengkap dengan maksimal 120 karakter.');
  if (role !== 'mahasiswa') {
    const nip = fields.nip.trim();
    if (!new RegExp('^' + NIP_PATTERN + '$').test(nip)) throw new Error('Masukkan NIP dengan 18 digit.');
    return {role,name,nip};
  }

  const nim = fields.nim.trim();
  if (!new RegExp('^' + NIM_PATTERN + '$').test(nim)) throw new Error('Masukkan NIM dengan 6–20 digit.');
  const program = fields.program.trim();
  if (!program || program.length > 120) throw new Error('Isi program studi dengan maksimal 120 karakter.');
  const entryYear = Number(fields.entryYear);
  if (!Number.isInteger(entryYear) || entryYear < MIN_ENTRY_YEAR || entryYear > currentEntryYear()) {
    throw new Error('Masukkan tahun angkatan yang valid.');
  }
  return {role,name,nim,program,entryYear};
}
