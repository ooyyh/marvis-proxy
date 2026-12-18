// 结构锁：4100404 命中后必须**换新票重试**（最多 2 次），而不是直接 403。
//
// 依据（2026-12-18 实测）：同一段文本、同一套头、同一个号 —— 11:55 被拦、13:55 原样 200；
// 150 条不同内容的压测 0 拦截。说明拦截是按请求打分、有概率性的，重发一次就可能过。
//
// 但也不能无限重试：每次 callUpstream 都会真的打上游，重试多了会拖长设备冷却。
// 这里锁三件事：重试存在、上限是 2 次、最终仍是 403（magpie 的非重试语义）。

import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import test from "node:test"

const loader = readFileSync(new URL("../src/hooks/loader.mjs", import.meta.url), "utf8")

test("4100404：命中后用新票重试，最多 2 次", () => {
  assert.match(loader, /for \(let attempt = 1; attempt <= 2; attempt\+\+\)/, "重试上限必须是 2 次")
  assert.match(loader, /const retry = await callUpstream\(body\)/, "必须重新调用 callUpstream（重新出票）")
  assert.match(loader, /attempt === 1 \? 700 : 2500/, "退避：0.7s / 2.5s")
})

test("4100404：两次都拦才回 403（保持非重试语义，别让宿主放大）", () => {
  assert.match(loader, /已用新票自动重试 2 次仍被拦/, "文案要说明已经重试过")
  assert.match(loader, /return errorResponse\(\s*403,\s*"risk_blocked"/s, "最终状态码必须是 403")
})
