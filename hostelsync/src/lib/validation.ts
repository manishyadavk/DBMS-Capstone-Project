export const isEmail = (v: string) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.trim());

export const isPhone = (v: string) => /^[0-9+() -]{7,20}$/.test(v.trim()) && v.replace(/\D/g, '').length >= 7;

export const isRoomNumber = (v: string) => /^[A-Za-z0-9-]{1,12}$/.test(v.trim());

export interface PasswordStrength {
  score: 0 | 1 | 2 | 3 | 4;
  label: string;
  checks: { label: string; ok: boolean }[];
}

export function passwordStrength(pw: string): PasswordStrength {
  const checks = [
    { label: 'At least 8 characters', ok: pw.length >= 8 },
    { label: 'Upper and lower case letters', ok: /[a-z]/.test(pw) && /[A-Z]/.test(pw) },
    { label: 'A number', ok: /\d/.test(pw) },
    { label: 'A symbol', ok: /[^A-Za-z0-9]/.test(pw) },
  ];
  let score = checks.filter((c) => c.ok).length as PasswordStrength['score'];
  if (pw.length < 8) score = Math.min(score, 1) as PasswordStrength['score'];
  const label = ['Too weak', 'Weak', 'Fair', 'Good', 'Strong'][score];
  return { score, label, checks };
}

/** Minimum accepted: 8+ chars and at least 3 of the 4 checks. */
export function passwordError(pw: string): string | null {
  if (!pw) return 'Enter a password.';
  if (pw.length < 8) return 'Use at least 8 characters.';
  if (passwordStrength(pw).score < 3) return 'Add a mix of upper/lower case letters, numbers or symbols.';
  return null;
}
