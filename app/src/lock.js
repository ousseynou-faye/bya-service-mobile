// Code d’accès de l’appareil. Il masque la boutique aux curieux ; il ne chiffre pas les données enregistrées.
// Seules des empreintes PBKDF2 sont gardées, jamais le code lui-même.
import {readRecord, writeRecord} from "./storage.js";

const KEY = "lock", ITERATIONS = 310_000, FREE_TRIES = 5;
const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
export const DELAYS = [[0, "Dès que je quitte l’application"], [1, "Après 1 minute"], [5, "Après 5 minutes"], [15, "Après 15 minutes"]];

async function digest(secret, salt, iterations) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({name: "PBKDF2", hash: "SHA-256", salt, iterations}, key, 256);
  return Array.from(new Uint8Array(bits), byte => byte.toString(16).padStart(2, "0")).join("");
}
const cleanRecovery = value => String(value).toUpperCase().replace(/[^A-Z0-9]/g, "");

// Attente imposée après 5 essais ratés : 30 s, puis le double à chaque erreur, 15 min au plus
export const waitAfter = fails => fails < FREE_TRIES ? 0 : Math.min(900, 30 * 2 ** (fails - FREE_TRIES));

export async function lockInfo() {
  const lock = await readRecord(KEY);
  return lock ? {enabled: true, delay: lock.delay} : {enabled: false, delay: 5};
}

// Active ou remplace le code. Renvoie le code de secours, affiché une seule fois.
export async function createLock(code, delay) {
  if (!/^\d{4,6}$/.test(code)) throw new Error("Choisissez un code de 4 à 6 chiffres.");
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const recovery = Array.from(crypto.getRandomValues(new Uint8Array(10)), byte => ALPHABET[byte % 32]).join("");
  await writeRecord(KEY, {salt, iterations: ITERATIONS, code: await digest(code, salt, ITERATIONS),
    recovery: await digest(recovery, salt, ITERATIONS), delay, fails: 0, until: 0});
  return recovery.slice(0, 5) + "-" + recovery.slice(5);
}

async function verify(secret, field) {
  const lock = await readRecord(KEY);
  if (!lock) return null;
  const wait = Math.ceil((lock.until - Date.now()) / 1000);
  if (wait > 0) throw new Error("Trop d’essais. Réessayez dans " + (wait > 90 ? Math.ceil(wait / 60) + " minutes." : wait + " secondes."));
  if (await digest(secret, lock.salt, lock.iterations) === lock[field]) {
    if (lock.fails) await writeRecord(KEY, {...lock, fails: 0, until: 0});
    return lock;
  }
  const fails = lock.fails + 1;
  await writeRecord(KEY, {...lock, fails, until: Date.now() + waitAfter(fails) * 1000});
  throw new Error(field === "code" ? "Code incorrect." : "Code de secours incorrect.");
}

export const unlock = code => verify(String(code), "code");

export async function removeLock(code) {
  await verify(String(code), "code");
  await writeRecord(KEY, null);
}

export async function recoverLock(recovery) {
  await verify(cleanRecovery(recovery), "recovery");
  await writeRecord(KEY, null);
}

export async function setLockDelay(delay) {
  const lock = await readRecord(KEY);
  if (lock) await writeRecord(KEY, {...lock, delay});
}
