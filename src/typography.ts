const NBSP  = '\u00A0';
const NNBSP = '\u202F';

export function frenchTypography(text: string): string {
  return text
    .replace(/\.{3}/g, '…')
    .replace(/(^|[^-])--(?!-)/g, '$1—')
    .replace(/'/g, '’')
    .replace(/"([^"]*)"/g, (_, inner: string) => `«${NBSP}${inner.trim()}${NBSP}»`)
    .replace(/«[ \t\u00A0\u202F]*/g, `«${NBSP}`)
    .replace(/[ \t\u00A0\u202F]*»/g, `${NBSP}»`)
    .replace(/([^\s(\[«])[ \t\u00A0\u202F]*([;!?])/g, `$1${NNBSP}$2`)
    // Pas d'espace avant « : » d'une heure (10:30) ou d'une URL (https://).
    .replace(/([^\s(\[«])[ \t\u00A0\u202F]*:(?![\d/])/g, `$1${NBSP}:`);
}
