import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  createSupabaseAuthUser,
  deleteSupabaseAuthUser,
  getRequiredSupabaseAuthConfig,
  setSupabaseAuthBanStatus,
  updateSupabaseAuthUser,
  verifyPasswordWithSupabase,
  type SupabaseAuthConfig,
} from "@/features/auth/supabase-auth";

const MOCK_CONFIG: SupabaseAuthConfig = {
  url: "https://mock-project.supabase.co/",
  anonKey: "sb_publishable_mock_key_value",
  serviceRoleKey: "sb_secret_mock_service_key_value",
};

const DUMMY_UUID = "11111111-2222-4333-8444-555555555555";
const DUMMY_HASH =
  "$argon2id$v=19$m=19456,t=2,p=1$AAAAAAAAAAAAAAAAAAAAAA$BBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBB";

function makeMockFetch(
  handler: (url: string, init?: RequestInit) => Response | Promise<Response>,
): typeof fetch {
  return (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === "string" ? input : input.toString();
    return handler(url, init);
  }) as typeof fetch;
}

describe("Phase 22.9 — Stage B: Supabase Auth REST Adapter", () => {
  it("validates required configuration and rejects missing values safely", () => {
    const cfg = getRequiredSupabaseAuthConfig(MOCK_CONFIG);
    assert.equal(cfg.url, "https://mock-project.supabase.co");

    assert.throws(
      () =>
        getRequiredSupabaseAuthConfig({
          url: "",
          anonKey: "x",
          serviceRoleKey: "y",
        }),
      /not properly configured/,
    );
  });

  it("verifies valid credentials, returns minimal identity only, and logs out temporary session", async () => {
    const calls: Array<{ url: string; method?: string; auth?: string | null; apikey?: string | null }> = [];
    const warnings: string[] = [];

    const identity = await verifyPasswordWithSupabase(
      "staff@littlecanada.test",
      "ValidPass#1",
      {
        config: MOCK_CONFIG,
        logWarning: (m) => warnings.push(m),
        fetchFn: makeMockFetch((url, init) => {
          const headers = new Headers(init?.headers);
          calls.push({
            url,
            method: init?.method,
            auth: headers.get("Authorization"),
            apikey: headers.get("apikey"),
          });

          if (url.includes("/token?grant_type=password")) {
            return Response.json({
              access_token: "super-secret-access-token",
              refresh_token: "super-secret-refresh-token",
              user: { id: DUMMY_UUID, email: "staff@littlecanada.test" },
            });
          }
          if (url.includes("/logout?scope=local")) {
            return new Response(null, { status: 204 });
          }
          throw new Error(`Unexpected URL: ${url}`);
        }),
      },
    );

    assert.deepEqual(identity, {
      supabaseAuthUserId: DUMMY_UUID,
      email: "staff@littlecanada.test",
    });
    assert.equal(calls.length, 2);
    assert.equal(calls[0]!.apikey, MOCK_CONFIG.anonKey);
    assert.equal(calls[0]!.auth, null);
    assert.equal(calls[1]!.url, "https://mock-project.supabase.co/auth/v1/logout?scope=local");
    assert.equal(calls[1]!.apikey, MOCK_CONFIG.anonKey);
    assert.equal(calls[1]!.auth, "Bearer super-secret-access-token");
    assert.equal(warnings.length, 0);
  });

  it("still succeeds when temporary-session logout fails and never leaks tokens", async () => {
    const warnings: string[] = [];
    const identity = await verifyPasswordWithSupabase(
      "staff@littlecanada.test",
      "ValidPass#1",
      {
        config: MOCK_CONFIG,
        logWarning: (m) => warnings.push(m),
        fetchFn: makeMockFetch((url) => {
          if (url.includes("/token?grant_type=password")) {
            return Response.json({
              access_token: "leaky-token-value",
              user: { id: DUMMY_UUID, email: "staff@littlecanada.test" },
            });
          }
          return new Response("internal error", { status: 500 });
        }),
      },
    );

    assert.deepEqual(identity, {
      supabaseAuthUserId: DUMMY_UUID,
      email: "staff@littlecanada.test",
    });
    assert.equal(warnings.length, 1);
    assert.ok(!warnings[0]!.includes("leaky-token-value"));
  });

  it("returns null on invalid credentials (HTTP 400/401)", async () => {
    for (const status of [400, 401]) {
      const res = await verifyPasswordWithSupabase(
        "staff@littlecanada.test",
        "WrongPass",
        {
          config: MOCK_CONFIG,
          fetchFn: makeMockFetch(
            () => Response.json({ error: "invalid_grant" }, { status }),
          ),
        },
      );
      assert.equal(res, null);
    }
  });

  it("creates users with password_hash import or plaintext password and supports banned creation", async () => {
    const bodies: Array<Record<string, unknown>> = [];
    const mockFetch = makeMockFetch((url, init) => {
      assert.equal(url, "https://mock-project.supabase.co/auth/v1/admin/users");
      assert.equal(init?.method, "POST");
      const headers = new Headers(init?.headers);
      assert.equal(headers.get("apikey"), MOCK_CONFIG.serviceRoleKey);
      assert.equal(headers.get("Authorization"), null);
      bodies.push(JSON.parse(String(init?.body)) as Record<string, unknown>);
      return Response.json({ id: DUMMY_UUID, email: "new@littlecanada.test" });
    });

    const imported = await createSupabaseAuthUser(
      {
        email: "new@littlecanada.test",
        passwordHash: DUMMY_HASH,
        emailConfirm: true,
        banned: true,
      },
      { config: MOCK_CONFIG, fetchFn: mockFetch },
    );
    assert.equal(imported.supabaseAuthUserId, DUMMY_UUID);
    assert.equal(bodies[0]!.password_hash, DUMMY_HASH);
    assert.equal(bodies[0]!.password, undefined);
    assert.equal(bodies[0]!.email_confirm, true);
    assert.equal(bodies[0]!.ban_duration, "876000h");

    await createSupabaseAuthUser(
      {
        email: "new@littlecanada.test",
        password: "PlainPassword#123",
      },
      { config: MOCK_CONFIG, fetchFn: mockFetch },
    );
    assert.equal(bodies[1]!.password, "PlainPassword#123");
    assert.equal(bodies[1]!.password_hash, undefined);
  });

  it("updates user attributes, bans/unbans cleanly, and deletes users (404 as missing)", async () => {
    const seen: Array<{ url: string; method?: string; body?: Record<string, unknown> }> = [];
    const mockFetch = makeMockFetch((url, init) => {
      const headers = new Headers(init?.headers);
      assert.equal(headers.get("apikey"), MOCK_CONFIG.serviceRoleKey);
      assert.equal(headers.get("Authorization"), null);
      const body = init?.body
        ? (JSON.parse(String(init.body)) as Record<string, unknown>)
        : undefined;
      seen.push({ url, method: init?.method, body });
      if (init?.method === "DELETE") {
        return new Response(null, { status: 200 });
      }
      return Response.json({ id: DUMMY_UUID, email: "updated@littlecanada.test" });
    });

    await updateSupabaseAuthUser(
      DUMMY_UUID,
      { email: "updated@littlecanada.test", emailConfirm: true, password: "New#123" },
      { config: MOCK_CONFIG, fetchFn: mockFetch },
    );
    assert.equal(seen[0]!.method, "PUT");
    assert.equal(seen[0]!.body!.email, "updated@littlecanada.test");
    assert.equal(seen[0]!.body!.email_confirm, true);
    assert.equal(seen[0]!.body!.password, "New#123");

    await setSupabaseAuthBanStatus(DUMMY_UUID, true, {
      config: MOCK_CONFIG,
      fetchFn: mockFetch,
    });
    assert.equal(seen[1]!.body!.ban_duration, "876000h");

    await setSupabaseAuthBanStatus(DUMMY_UUID, false, {
      config: MOCK_CONFIG,
      fetchFn: mockFetch,
    });
    assert.equal(seen[2]!.body!.ban_duration, "none");

    const delOk = await deleteSupabaseAuthUser(DUMMY_UUID, {
      config: MOCK_CONFIG,
      fetchFn: mockFetch,
    });
    assert.equal(delOk, "deleted");

    const delMissing = await deleteSupabaseAuthUser(DUMMY_UUID, {
      config: MOCK_CONFIG,
      fetchFn: makeMockFetch((_url, init) => {
        const headers = new Headers(init?.headers);
        assert.equal(headers.get("apikey"), MOCK_CONFIG.serviceRoleKey);
        assert.equal(headers.get("Authorization"), null);
        return new Response(null, { status: 404 });
      }),
    });
    assert.equal(delMissing, "missing");
  });

  it("handles 4xx/5xx, network errors, timeouts, and malformed responses without leaking secrets", async () => {
    const checkNoSecrets = (err: unknown) => {
      const msg = err instanceof Error ? err.message : String(err);
      assert.ok(!msg.includes(MOCK_CONFIG.serviceRoleKey));
      assert.ok(!msg.includes(MOCK_CONFIG.anonKey));
      assert.ok(!msg.includes("raw-provider-secret-detail"));
      return true;
    };

    // 422 conflict
    await assert.rejects(
      createSupabaseAuthUser(
        { email: "dup@littlecanada.test", password: "Pass#123" },
        {
          config: MOCK_CONFIG,
          fetchFn: makeMockFetch(
            () => Response.json({ msg: "raw-provider-secret-detail" }, { status: 422 }),
          ),
        },
      ),
      checkNoSecrets,
    );

    // 500 server error
    await assert.rejects(
      updateSupabaseAuthUser(
        DUMMY_UUID,
        { password: "Pass#123" },
        {
          config: MOCK_CONFIG,
          fetchFn: makeMockFetch(
            () => new Response("raw-provider-secret-detail", { status: 500 }),
          ),
        },
      ),
      checkNoSecrets,
    );

    // Network failure
    await assert.rejects(
      deleteSupabaseAuthUser(DUMMY_UUID, {
        config: MOCK_CONFIG,
        fetchFn: makeMockFetch(() => {
          throw new Error("ECONNRESET raw-provider-secret-detail");
        }),
      }),
      checkNoSecrets,
    );

    // Timeout (AbortError)
    await assert.rejects(
      createSupabaseAuthUser(
        { email: "slow@littlecanada.test", password: "Pass#123" },
        {
          config: MOCK_CONFIG,
          timeoutMs: 15,
          fetchFn: makeMockFetch(
            (_url, init) =>
              new Promise<Response>((_resolve, reject) => {
                init?.signal?.addEventListener("abort", () => {
                  const e = new Error("aborted");
                  e.name = "AbortError";
                  reject(e);
                });
              }),
          ),
        },
      ),
      /timed out/,
    );

    // Malformed JSON response
    await assert.rejects(
      createSupabaseAuthUser(
        { email: "bad@littlecanada.test", password: "Pass#123" },
        {
          config: MOCK_CONFIG,
          fetchFn: makeMockFetch(
            () => new Response("not-json", { status: 200 }),
          ),
        },
      ),
      /malformed response/,
    );
  });
});
