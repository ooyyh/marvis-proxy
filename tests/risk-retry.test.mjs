// 结构锁：4100404 要「换新票重试 1 次」+「本地冷却」，而不是无限重试或什么都不做。
//
// 依据（2026-12-18 实测）：
//   · 偶发：同一请求 11:55 被拦、13:55 直接 200
//   · 成片：11:19–12:01、14:18–14:47 两段 30–45 分钟窗口，窗口内重试只是续窗口
//     （0.3.7 的 3 次重试把一条请求拖到 85 秒仍是 403）
// 所以：命中 → 换新票再试 1 次；仍拦 → 记本地冷却 60s，期间不发上游。

import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import test from "node:test"

const loader = readFileSync(new URL("../src/hooks/loader.mjs", import.meta.url), "utf8")

test("4100404：默认只重试 1 次（上限 0–5，可配）", () => {
  assert.match(loader, /MARVIS_RISK_RETRIES/, "次数要能通过环境变量调")
  assert.match(loader, /Math\.min\(5,\s*Math\.max\(0,/, "必须夹在 0–5 之间")
  assert.match(loader, /\?\?\s*1\)/, "默认只重试 1 次（不是 3 次）")
  assert.match(loader, /const retry = await callUpstream\(body\)/, "必须重新出票（新 nonce / 新 uskey）")
})

test("4100404：命中后记本地冷却，窗口内不再打上游", () => {
  assert.match(loader, /riskCooldownUntil/, "要有本地冷却表")
  assert.match(loader, /MARVIS_RISK_COOLDOWN_MS/, "冷却时长可配")
  assert.match(loader, /冷却中：上一次 4100404 后还剩约/, "冷却期内直接本地失败，不往上打")
  assert.match(loader, /riskCooldownUntil\.set\(initial\.openid, until\)/, "命中后要写入冷却")
  assert.match(loader, /riskCooldownUntil\.delete\(initial\.openid\)/, "成功后要清除冷却")
})

test("4100404：冷却随时间递增（1 → 5 → 15 → 30 分钟）", () => {
  assert.match(loader, /riskStrikes/, "要有连续被拦计数")
  assert.match(loader, /\[1, 5, 15, 30\]/, "递增档位")
  assert.match(loader, /riskStrikes\.delete\(initial\.openid\)/, "成功后清零")
})

test("4100404：最终仍是 403（magpie 非重试语义）", () => {
  assert.match(loader, /return errorResponse\(\s*403,\s*"risk_blocked"/s, "最终状态码必须是 403")
})
