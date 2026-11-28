import { randomBytes } from "node:crypto";

type SharedFile = { path: string; mimeType: string; size: number; mtimeMs: number };

const shareDuration = 60 * 60 * 1000;
// 仅宿主读取并完成工作区授权的参考素材可分享，供应商无法自行指定路径。
const sharableInputs = new WeakMap<object, SharedFile>();
// ACT: 令牌只存于当前进程内存，重启即失效且不支持多实例；多实例部署时改为共享密钥的 HMAC 签名令牌。
const sharedFiles = new Map<string, SharedFile & { expiresAt: number }>();

export function markSharable(input: MediaInput, file: SharedFile) {
  sharableInputs.set(input, file);
}

function publicBaseUrl() {
  const value = process.env.TOONFLOW_PUBLIC_URL?.trim();
  if (!value) throw new Error("未配置公网地址 TOONFLOW_PUBLIC_URL，无法将本地参考素材提供给供应商下载");
  const url = URL.canParse(value) ? new URL(value) : null;
  if (!url || !["http:", "https:"].includes(url.protocol) || url.username || url.password || url.search || url.hash) {
    throw new Error("TOONFLOW_PUBLIC_URL 须为不含账号、查询参数的 HTTP(S) 地址");
  }
  return url.origin + url.pathname.replace(/\/+$/, "");
}

export function shareMedia(input: MediaInput) {
  const file = sharableInputs.get(input);
  if (!file) throw new Error("只能分享本次生成请求中的工作区参考素材");
  const baseUrl = publicBaseUrl();
  const now = Date.now();
  // ACT: 签发时线性清理过期令牌；单进程每次生成只签发少量令牌，规模可忽略。
  for (const [token, entry] of sharedFiles) if (entry.expiresAt <= now) sharedFiles.delete(token);
  const token = randomBytes(32).toString("base64url");
  sharedFiles.set(token, { ...file, expiresAt: now + shareDuration });
  return `${baseUrl}/api/ai/media/shared?token=${token}`;
}

export function getSharedMedia(token: string) {
  const entry = sharedFiles.get(token);
  if (!entry || entry.expiresAt > Date.now()) return entry;
  sharedFiles.delete(token);
}
