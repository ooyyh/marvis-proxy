// `-114 / msg:42002` 的判定锁：什么时候算「登录态结束」，什么时候只是「稍后再试」。
//
// 实测（2026-12-17）：已过期的微信号回 -114，同一时刻仍然有效的 QQ 号回 code:0。
// 误判成 expired 会踢掉还能用的号；误判成可重试会让死号一直占着路由。
import assert from "node:assert/strict"
import test from "node:test"

import { refreshHook } from "../src/hooks/refresh.mjs"

const originalFetch = globalThis.fetch

function stub(code, msg) {
  globalThis.fetch = async () =>
    new Response(JSON.stringify({ code, msg, user_info: null }), {
      status: 200,
      headers: { "content-type": "application/json" },
    })
}

const acct = (openid, expires) => ({
  type: "oauth",
  access: "access-placeholder",
  refresh: `refresh-${openid}`,
  expires,
  metadata: { openid, guid: "guid-placeholder", loginType: "2" },
})

test("-114 且本地 expires 已过去 → signIn: expired（不再无限重试）", async () => {
  stub(-114, "type:business, code:-114, msg:42002")
  try {
    await assert.rejects(
      () => refreshHook()(acct("OPENID_A", Date.now() - 60_000)),
      (err) => err?.signIn === "expired",
    )
  } finally {
    globalThis.fetch = originalFetch
  }
})

test("-114 但本地 expires 还没到 → 不标 expired（留给宿主重试）", async () => {
  stub(-114, "type:business, code:-114, msg:42002")
  try {
    await assert.rejects(
      () => refreshHook()(acct("OPENID_B", Date.now() + 3_600_000)),
      (err) => err?.signIn === undefined,
    )
  } finally {
    globalThis.fetch = originalFetch
  }
})

test("code:0 仍然正常续期（对照组，别把成功也判成失败）", async () => {
  globalThis.fetch = async () =>
    new Response(
      JSON.stringify({
        code: 0,
        msg: "RC_SUCCESS",
        user_info: { access_token: "new-access", refresh_token: "", expires_in: "2592000" },
      }),
      { status: 200, headers: { "content-type": "application/json" } },
    )
  try {
    const out = await refreshHook()(acct("OPENID_C", Date.now() + 3_600_000))
    assert.equal(out.access, "new-access")
    assert.equal(out.expires > Date.now() + 29 * 24 * 3_600_000, true)
  } finally {
    globalThis.fetch = originalFetch
  }
})
