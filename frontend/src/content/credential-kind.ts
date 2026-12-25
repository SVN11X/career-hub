const OTHER_CREDENTIAL = /\b(applied skills|accreditation)\b/i;

/**
 * Tell a certification from an accreditation or a Microsoft Applied Skills credential.
 * Issuers write the kind in the official name, so no extra field is needed.
 */
export function isCertification(name: string): boolean {
  return !OTHER_CREDENTIAL.test(name);
}

export const OTHER_CREDENTIALS_LABEL = "Acreditaciones y Applied Skills";
