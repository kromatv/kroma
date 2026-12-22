/** A person's first and last initials, "George MacKay" reading "GM". */
export function initials(name: string): string {
  const names = name.match(/\S+/g) ?? ['?'];
  const ends = [...names.slice(0, 1), ...names.slice(1).slice(-1)];
  return ends
    .map((one) => one.charAt(0))
    .join('')
    .toUpperCase();
}
