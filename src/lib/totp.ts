import "server-only";
import { generateSecret, generateURI, verify } from "otplib";
import QRCode from "qrcode";
import { decrypt, encrypt } from "./auth";

export function newTotpSecret() {
  const secret = generateSecret();
  return { secret, encrypted: encrypt(secret) };
}

export async function totpQr(secret: string, email: string) {
  const uri = generateURI({ issuer: "Grubly", label: email, secret });
  return { uri, qr: await QRCode.toDataURL(uri, { margin: 1, width: 240 }) };
}

/** Accepts the current code, and the one before/after it, for clock drift. */
export async function checkTotp(encryptedSecret: string, code: string) {
  const result = await verify({ secret: decrypt(encryptedSecret), token: code, epochTolerance: 30 });
  return result.valid;
}
