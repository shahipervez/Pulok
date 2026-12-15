/** Small validators shared by forms. Each returns "" when the value is fine, else a short message for the person. */

export const CV_TYPES = [".pdf", ".docx", ".txt"];
export const CV_MAX_BYTES = 5 * 1024 * 1024;

/** A CV file the server can read: PDF/DOCX/TXT, not empty, at most 5 MB. */
export function cvFileError(file) {
  if (!file) return "Choose your CV first (PDF, DOCX or TXT).";
  const name = String(file.name || "").toLowerCase();
  if (!CV_TYPES.some((ext) => name.endsWith(ext))) return "That file type can't be read. Upload a PDF, DOCX or TXT file.";
  if (!file.size) return "That file is empty. Choose your CV again.";
  if (file.size > CV_MAX_BYTES) return `That file is ${(file.size / 1048576).toFixed(1)} MB. The limit is 5 MB — export a smaller PDF.`;
  return "";
}

/** A plausible email address (the server makes the final check). */
export function emailError(value) {
  const v = String(value ?? "").trim();
  if (!v) return "Enter your email address.";
  if (v.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@.]{2,}$/.test(v)) return "That email address doesn't look right.";
  return "";
}

/** A Bangladeshi mobile number: 01XXXXXXXXX, optionally +880 / 880 in front; spaces and dashes are ignored. */
export function bdPhoneError(value) {
  const v = String(value ?? "").replace(/[\s-]/g, "");
  if (!v) return "Enter your phone number.";
  if (!/^(?:\+?880|0)1[3-9]\d{8}$/.test(v)) return "Use a Bangladeshi mobile number like 01712345678.";
  return "";
}

/** True when the text contains Bangla (Bengali script) letters. */
export const hasBangla = (s) => /[ঀ-৿]/.test(String(s ?? ""));
