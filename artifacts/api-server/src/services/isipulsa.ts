import https from "https";
import zlib from "zlib";
import qs from "querystring";
import { loadSettings } from "./settings.js";

const BASE = "isipulsa.web.id";

let _validators: { name: string; regex: string | null }[] | null = null;
let _validatorTs = 0;
const VALIDATOR_TTL = 3_600_000;

function apiCall(apiPath: string, params: Record<string, string>, auth?: { username: string; token: string }): Promise<Record<string, unknown>> {
  return new Promise((resolve, reject) => {
    const settings = loadSettings();
    const ver = settings.appVersionCode || "250608";
    const { username, token } = auth || {};
    const body = qs.stringify({
      app_version_code: ver,
      app_version_name: "25.06.08",
      ...(username ? { auth_username: username, auth_token: token } : {}),
      ...params,
    });
    const req = https.request(
      {
        hostname: BASE,
        path: apiPath,
        method: "POST",
        headers: {
          "content-type": "application/x-www-form-urlencoded",
          "user-agent": "okhttp/4.12.0",
          "accept-encoding": "gzip",
          "content-length": Buffer.byteLength(body),
        },
      },
      (res) => {
        const chunks: Buffer[] = [];
        res.on("data", (c) => chunks.push(c));
        res.on("end", () => {
          const raw = Buffer.concat(chunks);
          const parse = (buf: Buffer) => {
            try {
              resolve(JSON.parse(buf.toString()) as Record<string, unknown>);
            } catch (e) {
              reject(e);
            }
          };
          if ((res.headers["content-encoding"] || "").includes("gzip")) {
            zlib.gunzip(raw, (e, b) => (e ? reject(e) : parse(b)));
          } else {
            parse(raw);
          }
        });
      }
    );
    req.on("error", reject);
    req.write(body);
    req.end();
  });
}

export function apiGet(params: Record<string, string>, auth?: { username: string; token: string }) {
  return apiCall("/api/v2/get", { vss: "1", ...params }, auth);
}

export function apiOrder(params: Record<string, string>, auth?: { username: string; token: string }) {
  return apiCall("/api/v2/order", params, auth);
}

function extractToken(res: Record<string, unknown>, username: string): { success: true; username: string; token: string } | null {
  const results = res.results as Record<string, unknown> | undefined;
  const token =
    (res.auth_token as string) ||
    (res.token as string) ||
    (res.access_token as string) ||
    ((res.user as Record<string, string>)?.auth_token) ||
    ((res.user as Record<string, string>)?.token) ||
    ((res.data as Record<string, string>)?.auth_token) ||
    ((res.data as Record<string, string>)?.token) ||
    (results?.auth_token as string) ||
    (results?.token as string) ||
    (results?.access_token as string) ||
    null;
  if (!token) return null;
  const uname = (res.username as string) || (results?.username as string) || username;
  return { success: true, username: uname, token };
}

export async function doLogin(
  username: string,
  password: string
): Promise<
  | { success: true; username: string; token: string }
  | { success: false; message: string }
  | { needsOtp: true; otpSentTo: string; _username: string; _password: string }
> {
  const res = await apiCall("/api/v2/login", { username, password });
  if (!res.success) return { success: false, message: (res.message as string) || "Login gagal" };

  // Check if OTP is required
  const results = res.results as Record<string, unknown> | undefined;
  if (results?.otp) {
    const otpSentTo = (results.otp_value as string) || (results.otp as string);
    return { needsOtp: true, otpSentTo, _username: username, _password: password };
  }

  const extracted = extractToken(res, username);
  if (!extracted) {
    return { success: false, message: "Login berhasil tapi token tidak ditemukan. Response: " + JSON.stringify(res).slice(0, 200) };
  }
  return extracted;
}

export async function doVerifyOtp(
  username: string,
  password: string,
  otp: string
): Promise<{ success: true; username: string; token: string } | { success: false; message: string }> {
  // Try sending OTP back to the same login endpoint with otp param
  const res = await apiCall("/api/v2/login", { username, password, otp });
  if (!res.success) return { success: false, message: (res.message as string) || "Verifikasi OTP gagal" };

  const extracted = extractToken(res, username);
  if (!extracted) {
    // Fallback: try dedicated verify endpoint
    try {
      const res2 = await apiCall("/api/v2/verify_otp", { username, otp });
      if (!res2.success) return { success: false, message: (res2.message as string) || "OTP tidak valid" };
      const ext2 = extractToken(res2, username);
      if (ext2) return ext2;
    } catch {}
    return { success: false, message: "OTP terkirim tapi token tidak ditemukan. Response: " + JSON.stringify(res).slice(0, 200) };
  }
  return extracted;
}

export async function getValidators(): Promise<{ name: string; regex: string | null }[]> {
  if (_validators && Date.now() - _validatorTs < VALIDATOR_TTL) return _validators;
  const settings = loadSettings();
  const auth = settings.isipulsaUsername ? { username: settings.isipulsaUsername, token: settings.isipulsaToken } : undefined;
  try {
    const res = await apiGet({ "requests[2]": "validators" }, auth);
    const v = res.validators as { success: boolean; results: { name: string; regex: string | null }[] };
    if (v?.success) {
      _validators = v.results;
      _validatorTs = Date.now();
    }
  } catch {}
  return _validators || [];
}

export function detectOperator(nomor: string, validators: { name: string; regex: string | null }[]): string | null {
  let n = String(nomor).replace(/\D/g, "");
  if (n.startsWith("62")) n = "0" + n.slice(2);
  for (const v of validators) {
    if (v.regex && new RegExp(v.regex).test(n)) return v.name;
  }
  return null;
}
