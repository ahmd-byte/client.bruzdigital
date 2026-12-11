const secrets = [
  /-----BEGIN/,
  /\b(gh[pousr]_|github_pat_|glpat-|xox[abprs]-|sk-|sk_|rk_|pk_live|sb_secret_|whsec_|re_[A-Za-z0-9]{8}|AIza|ya29\.|npm_[A-Za-z0-9]{8})/,
  /\b(AKIA|ASIA)[A-Z0-9]{12,}/,
  /\beyJ[A-Za-z0-9_-]{10,}/,
  // password=…, API key: …, "token is" without a value is fine.
  /\b(pass(word|wd|phrase)?|pwd|secret|token|credentials?|(api|access|private|secret)[ _-]?key)\b\s*[:=]\s*\S/i,
  /\b[a-z][a-z0-9+.-]*:\/\/[^\s/:@]+:[^\s@]+@/i,
];

/** A long run of mixed letters and digits is more likely a key than a word. */
function looksRandom(text: string) {
  return (text.match(/[A-Za-z0-9+/_=-]{24,}/g) ?? []).some(
    (run) =>
      !/^[0-9a-f]{40}$/.test(run) &&
      /\d/.test(run) &&
      /[A-Za-z]/.test(run) &&
      !/[/-].*[/-]/.test(run),
  );
}

export const WITHHELD = "Withheld, because it may contain a secret";
const gone = "[removed]";

/**
 * Removes private details from text that came from outside. If anything in it looks like a secret,
 * none of it is kept.
 */
export function redact(text: string) {
  if (looksRandom(text) || secrets.some((pattern) => pattern.test(text))) return WITHHELD;
  return (
    text
      .replace(/\b[a-z][a-z0-9+.-]*:\/\/\S+/gi, gone)
      .replace(/\bwww\.\S+/gi, gone)
      .replace(/[^\s@<>()]+@[^\s@<>()]+\.[^\s@<>()]+/g, gone)
      // Someone's username.
      .replace(/(^|[^\w@])@[A-Za-z0-9][\w-]*/g, `$1${gone}`)
      .replace(/\b\d{1,3}(\.\d{1,3}){3}\b/g, gone)
      .replace(/(?<![\w:])(?:[0-9a-f]{0,4}:){3,7}[0-9a-f]{0,4}(?![\w:])/gi, gone)
      // Dates have 8 digits, so anything longer is treated as a phone number.
      .replace(/\+?\d[\d\s().-]{7,}\d/g, (run) => (run.replace(/\D/g, "").length >= 9 ? gone : run))
  );
}
