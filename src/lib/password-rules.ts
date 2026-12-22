// Rules for the panel's passwords, the same on the screen and on the server.
export const MIN_PASSWORD = 10;
const COMMON = ['password', 'senha', '123456', '654321', 'qwerty', 'asdfgh', 'abc123', '111111', '000000', 'zalie', 'admin', 'mudar', 'brasil', 'iloveyou', 'teamo'];

/** null when the password is fine, or what is wrong with it. */
export function passwordProblem(pw: string, who: { email?: string; name?: string } = {}): string | null {
  if (pw.length < MIN_PASSWORD) return `A senha precisa ter pelo menos ${MIN_PASSWORD} caracteres.`;
  if (pw.length > 72) return 'A senha pode ter no máximo 72 caracteres.'; // bcrypt ignores what comes after
  const s = pw.toLowerCase();
  if (new Set(s).size < 5) return 'Essa senha repete muito as mesmas letras. Misture mais.';
  // a common word is only a problem when there is little else in the password
  const rest = [...COMMON, ...(who.email ? [who.email.toLowerCase().split('@')[0]] : []), ...(who.name ? who.name.toLowerCase().split(/\s+/) : [])]
    .filter(w => w.length >= 4).reduce((r, w) => r.split(w).join(''), s).replace(/[\d\W_]+$/, '');
  if (rest.length < 4) return 'Essa senha é fácil de adivinhar. Use o botão Gerar ou junte 3 palavras que não têm a ver com você.';
  return null;
}
