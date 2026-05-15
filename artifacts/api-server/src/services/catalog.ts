import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const CATALOG_PATH = path.join(__dirname, "../../database/pulsa_catalog.json");
const USERS_PATH = path.join(__dirname, "../../database/pulsa_users.json");

export interface CatalogEntry {
  voucherId: string;
  harga: number;
  nama: string;
  operator: string;
  createdAt: string;
}

export interface CatalogMap {
  [kode: string]: CatalogEntry;
}

export interface UserEntry {
  username: string;
  token: string;
  loginAt: string;
}

export interface UserMap {
  [jidKey: string]: UserEntry;
}

export function loadCatalog(): CatalogMap {
  try {
    if (fs.existsSync(CATALOG_PATH)) {
      return JSON.parse(fs.readFileSync(CATALOG_PATH, "utf8"));
    }
  } catch {}
  return {};
}

export function saveCatalog(data: CatalogMap): void {
  fs.mkdirSync(path.dirname(CATALOG_PATH), { recursive: true });
  fs.writeFileSync(CATALOG_PATH, JSON.stringify(data, null, 2));
}

export function loadUsers(): UserMap {
  try {
    if (fs.existsSync(USERS_PATH)) {
      return JSON.parse(fs.readFileSync(USERS_PATH, "utf8"));
    }
  } catch {}
  return {};
}

export function saveUsers(data: UserMap): void {
  fs.mkdirSync(path.dirname(USERS_PATH), { recursive: true });
  fs.writeFileSync(USERS_PATH, JSON.stringify(data, null, 2));
}

export function guessOperator(nama: string): string {
  const n = nama.toLowerCase();
  if (n.includes("telkomsel") || n.includes("simpati") || n.includes("kartu as") || n.includes("loop")) return "Telkomsel";
  if (n.includes("xl") || n.includes("xtra")) return "XL";
  if (n.includes("axis")) return "Axis";
  if (n.includes("indosat") || n.includes("im3") || n.includes("ooredoo")) return "Indosat";
  if (n.includes("three") || n.includes("tri") || n.includes(" 3 ") || n.includes("3id")) return "Three";
  if (n.includes("smartfren")) return "Smartfren";
  if (n.includes("pln") || n.includes("token")) return "PLN";
  if (n.includes("byu")) return "Byu";
  return "Umum";
}
