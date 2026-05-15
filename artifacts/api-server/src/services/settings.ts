import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SETTINGS_PATH = path.join(__dirname, "../../database/settings.json");

export interface BotSettingsData {
  isipulsaUsername: string;
  isipulsaToken: string;
  ownerNumber: string;
  botName: string;
  appVersionCode: string;
}

const defaults: BotSettingsData = {
  isipulsaUsername: "",
  isipulsaToken: "",
  ownerNumber: "",
  botName: "Bot Pulsa",
  appVersionCode: "250608",
};

export function loadSettings(): BotSettingsData {
  try {
    if (fs.existsSync(SETTINGS_PATH)) {
      return { ...defaults, ...JSON.parse(fs.readFileSync(SETTINGS_PATH, "utf8")) };
    }
  } catch {}
  return { ...defaults };
}

export function saveSettings(data: Partial<BotSettingsData>): BotSettingsData {
  const current = loadSettings();
  const updated = { ...current, ...data };
  fs.mkdirSync(path.dirname(SETTINGS_PATH), { recursive: true });
  fs.writeFileSync(SETTINGS_PATH, JSON.stringify(updated, null, 2));
  return updated;
}
