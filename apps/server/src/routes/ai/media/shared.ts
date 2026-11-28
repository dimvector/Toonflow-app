import { stat } from "@toonflow/file";
import { Router } from "express";
import { z } from "zod";
import { validateFields } from "@/lib/middleware";
import { sendFile } from "@/utils/fileHttp";
import u from "@/utils";

// 供应商平台凭临时令牌下载参考素材，不需要登录；令牌由宿主在生成时签发。
export default Router().get("/", validateFields({ token: z.string().regex(/^[\w-]{43}$/) }, "query"), async (req, res, next) => {
  const shared = u.mediaShared.getSharedMedia(req.query.token as string);
  if (!shared) throw Object.assign(new Error("素材地址无效或已过期"), { status: 404 });
  const info = await stat(shared.path).catch(() => undefined);
  if (!info?.isFile() || info.size !== shared.size || info.mtimeMs !== shared.mtimeMs) {
    throw Object.assign(new Error("参考素材已被修改或删除"), { status: 410 });
  }
  res.set({ "Cache-Control": "no-store", "Content-Security-Policy": "sandbox", "Content-Type": shared.mimeType, "X-Content-Type-Options": "nosniff" });
  await sendFile(res, shared.path, { dotfiles: "allow" }, err => { if (err) next(err); });
});
