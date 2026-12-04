const PBKDF2_ITERATIONS = 120_000;

export type WithdrawalPinCredentials = {
  withdrawalPinSalt: string;
  withdrawalPinHash: string;
};

function toHex(bytes: Uint8Array): string {
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

function fromHex(hex: string): Uint8Array<ArrayBuffer> {
  const result = new Uint8Array(new ArrayBuffer(hex.length / 2));
  for (let index = 0; index < result.length; index += 1) {
    result[index] = Number.parseInt(hex.slice(index * 2, index * 2 + 2), 16);
  }
  return result;
}

export function isSixDigitPin(value: string): boolean {
  return /^\d{6}$/.test(value);
}

async function derivePinHash(pin: string, saltHex: string): Promise<string> {
  const material = await crypto.subtle.importKey("raw", new TextEncoder().encode(pin), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", salt: fromHex(saltHex), iterations: PBKDF2_ITERATIONS, hash: "SHA-256" }, material, 256);
  return toHex(new Uint8Array(bits));
}

export async function createWithdrawalPinCredentials(pin: string): Promise<WithdrawalPinCredentials> {
  if (!isSixDigitPin(pin)) throw new Error("Withdrawal PIN must be 6 digits.");
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const withdrawalPinSalt = toHex(salt);
  return { withdrawalPinSalt, withdrawalPinHash: await derivePinHash(pin, withdrawalPinSalt) };
}

export async function verifyWithdrawalPin(pin: string, credentials: Partial<WithdrawalPinCredentials>): Promise<boolean> {
  if (!isSixDigitPin(pin) || !credentials.withdrawalPinSalt || !credentials.withdrawalPinHash) return false;
  const candidate = await derivePinHash(pin, credentials.withdrawalPinSalt);
  return candidate === credentials.withdrawalPinHash;
}
