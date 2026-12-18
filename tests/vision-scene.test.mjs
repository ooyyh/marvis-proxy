// 结构锁：scene 决定网关路由，插件必须按「请求内容 + 选项」选对 scene。
//
// 实测（2026-12-18，同一账号、同一句提示、只差 scene）：
//   model=deepseek-v4.1-flash-official
//     scene=chat        → served=deepseek-v4-flash-volcengine      （点名 4.1 被降级）
//     scene=agent_chat  → served=deepseek-v4.1-flash-official      （真的 4.1）
//   model=hunyuan-turbos-vision + 图片
//     scene=chat        → served=deepseek-v4-flash-volcengine，答 blue/green/white（瞎猜）
//     scene=vision      → served=HY-Vision-2.0-instruct，答 Red（正确）
//
// 注意：4100404 的复现是「走 magpie 网关 403 / 直连 loader 200」，
// 与 scene 无关（agent_chat 直连稳定 200）—— 不要再把它归因到 agent_chat。
//
// 没有 native/ 时构建不了请求头，所以这里是源码级结构锁，不跑真实请求。

import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import test from "node:test"

const loader = readFileSync(new URL("../src/hooks/loader.mjs", import.meta.url), "utf8")
const bridge = readFileSync(new URL("../src/marvis/vision-bridge.mjs", import.meta.url), "utf8")
const context = readFileSync(new URL("../src/context.mjs", import.meta.url), "utf8")

test("loader：点名模型走 agent_chat，并由 real_model_scene 开关控制", () => {
  assert.match(loader, /realModelScene\(\)/, "必须读 real_model_scene 开关")
  assert.match(loader, /scene\s*=\s*"agent_chat"/, "点名模型必须能走 agent_chat")
  assert.match(loader, /\/-auto\$\/\.test\(/, "自动槽位（*-auto）要排除在 agent_chat 之外")
  assert.match(context, /real_model_scene/, "开关必须声明在 PLUGIN_OPTIONS 里，UI 才点得到")
})

test("loader：带图 + 原生视觉槽位用 scene: vision", () => {
  assert.match(loader, /hasImageParts\([^)]*\)\s*&&\s*isNativeVisionSlot\(/, "按「有图 && 原生视觉槽位」判定")
  assert.match(loader, /scene\s*=\s*"vision"/, "必须真的把 scene 设成 vision")
})

test("视觉桥：取图描述请求自己也要走 scene: vision", () => {
  assert.match(bridge, /scene:\s*"vision"/, "否则桥拿到的是纯文本模型的胡说，主模型再基于胡说回答")
})

test("protocol：scene 会写进 Marvis-Scene 与 busInfo.marvisScene（uskey 绑定）", () => {
  const protocol = readFileSync(new URL("../src/marvis/protocol.mjs", import.meta.url), "utf8")
  assert.match(protocol, /Marvis-Scene/, "必须发 Marvis-Scene 头")
  assert.match(protocol, /marvisScene=/, "uskey 的 busInfo 必须带同一个 scene")
})
