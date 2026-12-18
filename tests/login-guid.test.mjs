// 结构锁：登录默认用本机官方客户端的 svid 当 guid。
//
// 2026-12-18 实测：同一个号、同一个 IP，官方客户端正常、插件 403；
// qimei36 与 clientVersion 都一致，唯一剩下的差异就是 guid —— 官方用注册表 svid
// (35c5219925a09242cc1d84c65492b5ad)，插件给每号随机一个。
// 旧 token 换 guid 会 401（绑定），所以只能在**登录那一刻**用 svid。
//
// 代价：同一 guid 只保留一个登录态（不要和官方客户端同时登同一个号）；
// 想回到「每号一个随机设备」设 MARVIS_USE_SVID_GUID=0。

import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import test from "node:test"

const methods = readFileSync(new URL("../src/hooks/methods.mjs", import.meta.url), "utf8")

test("登录 guid 默认走 deviceGuid()（svid），可关", () => {
  assert.match(methods, /function loginGuid\(\)/, "要有 loginGuid 助手")
  assert.match(methods, /MARVIS_USE_SVID_GUID/, "开关要能读")
  assert.match(methods, /return deviceGuid\(\) \|\| newDeviceGuid\(\)/, "默认优先 svid")
})

test("两个登录入口（授权页 / 手动贴回调）都用 loginGuid", () => {
  const hits = methods.match(/const guid = loginGuid\(\)/g) ?? []
  assert.equal(hits.length, 2, "oauthLogin 与 manualPasteLogin 都要用 loginGuid")
  assert.ok(!/const guid = newDeviceGuid\(\)/.test(methods), "authorize 里不能再直接随机 guid")
})
