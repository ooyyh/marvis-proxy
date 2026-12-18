// 结构锁：4100404 命中后必须**换新票重试**（默认 3 次、退避递增），而不是直接 403。
//
// 依据（2026-12-18 实测）：同一段文本、同一套头、同一个号 —— 11:55 被拦、13:55 原样 200；
// 150 条不同内容的压测 0 拦截。说明拦截是按请求打分、有概率性的，重发就可能过。
//
// 但也不能无限重试：每次 callUpstream 都会真的打上游，重试多了会拖长设备冷却。
// 这里锁四件事：有重试、有上限、退避递增、最终仍是 403（magpie 的非重试语义）。

import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import test from "node:test"

const loader = readFileSync(new URL("../src/hooks/loader.mjs", import.meta.url), "utf8")

test("4100404：用新票重试，次数有上限且可配", () => {
  assert.match(loader, /MARVIS_RISK_RETRIES/, "重试次数要能通过环境变量调")
  assert.match(loader, /Math\.min\(5,\s*Math\.max\(0,/, "必须夹在 0–5 之间，不能无限")
  assert.match(loader, /for \(let attempt = 0; attempt < retries; attempt\+\+\)/, "循环受 retries 约束")
  assert.match(loader, /const retry = await callUpstream\(body\)/, "必须重新调用 callUpstream（重新出票）")
})

test("4100404：退避递增 + 抖动", () => {
  assert.match(loader, /\[700, 3000, 10000, 20000, 30000\]/, "退避序列")
  assert.match(loader, /Math\.random\(\) \* 400/, "要有抖动，避免和其他客户端撞在同一毫秒")
})

test("4100404：重试耗尽才回 403（保持非重试语义，别让宿主放大）", () => {
  assert.match(loader, /已用新票自动重试 \$\{riskAttempts\} 次仍被拦/, "文案要报出实际重试次数")
  assert.match(loader, /return errorResponse\(\s*403,\s*"risk_blocked"/s, "最终状态码必须是 403")
})
