import { HttpError } from "./http-error";

/**
 * Meta sends WhatsApp IDs as digits only, but people type spaces, dashes and
 * a leading plus sign. Normalise to digits for storage and comparison.
 */
export function normalizeWaId(input: string): string {
  const digits = input.replace(/\D/g, "");

  if (digits.length < 7 || digits.length > 15) {
    throw new HttpError(
      400,
      "Enter a valid phone number including the country code",
      "INVALID_PHONE_NUMBER",
    );
  }

  return digits;
}
