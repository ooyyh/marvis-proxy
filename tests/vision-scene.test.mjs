// 结构锁：scene 决定网关路由，插件必须按「请求内容」选对 scene。
//
// 实测（2026-12-17/18，同一账号、同一句提示、只差 scene）：
//   model=deepseek-v4.1-flash-official
//     scene=chat        → served=deepseek-v4-flash-volcengine      （点名 4.1 也被降级）
//     scene=agent_chat  → served=deepseek-v4.1-flash-official      （3/3 稳定）
//   model=hunyuan-turbos-vision + 图片
//     scene=chat        → served=deepseek-v4-flash-volcengine，答 blue/green/white（瞎猜）
//     scene=vision      → served=HY-Vision-2.0-instruct，答 Red（正确）
//
// 没有 native/ 时构建不了请求头，所以这里是源码级结构锁，不跑真实请求。

import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import test from "node:test"

const loader = readFileSync(new URL("../src/hooks/loader.mjs", import.meta.url), "utf8")
const bridge = readFileSync(new URL("../src/marvis/vision-bridge.mjs", import.meta.url), "utf8")

test("loader：**不要**用 agent_chat（能拿到 4.1，但会把账号推进 4100404）", () => {
  assert.ok(!/scene\s*=\s*"agent_chat"/.test(loader), "agent_chat 是已知的 4100404 触发点，不能出现在 loader 里")
  assert.ok(!/scene:\s*"agent_chat"/.test(loader), "同上：不能通过 opts 传 agent_chat")
})

test("loader：带图 + 原生视觉槽位用 scene: vision", () => {
  assert.match(loader, /hasImageParts\([^)]*\)\s*&&\s*isNativeVisionSlot\(/, "按「有图 && 原生视觉槽位」判定")
  assert.match(loader, /scene:\s*"vision"/, "必须真的把 scene 设成 vision")
})

test("视觉桥：取图描述请求自己也要走 scene: vision", () => {
  assert.match(bridge, /scene:\s*"vision"/, "否则桥拿到的是纯文本模型的胡说，主模型再基于胡说回答")
})

test("protocol：scene 会写进 Marvis-Scene 与 busInfo.marvisScene（uskey 绑定）", () => {
  const protocol = readFileSync(new URL("../src/marvis/protocol.mjs", import.meta.url), "utf8")
  assert.match(protocol, /Marvis-Scene/, "必须发 Marvis-Scene 头")
  assert.match(protocol, /marvisScene=/, "uskey 的 busInfo 必须带同一个 scene")
})
