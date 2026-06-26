import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { supabaseAdmin } from "@/integrations/supabase/client.server";

async function assertAdmin(userId: string) {
  const { data, error } = await supabaseAdmin
    .from("user_roles")
    .select("role")
    .eq("user_id", userId)
    .eq("role", "admin")
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) throw new Error("Forbidden: admin only");
}

export const getSyncConfig = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context.userId);
    const secret = process.env.SYNC_SECRET_KEY ?? "";
    return { secret, hasSecret: secret.length > 0 };
  });

export const testSyncEndpoint = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z.object({ endpointUrl: z.string().url() }).parse(input),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context.userId);
    const secret = process.env.SYNC_SECRET_KEY;
    if (!secret) throw new Error("SYNC_SECRET_KEY is not configured");

    const testEmail = `test+${Date.now()}@fynmobility.com`;
    const res = await fetch(data.endpointUrl, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-sync-secret": secret,
      },
      body: JSON.stringify({
        email: testEmail,
        full_name: "Sync Test User",
        role: "user",
      }),
    });

    const text = await res.text();
    let parsedJson: { success?: boolean; user_id?: string; error?: string; password?: string } = {};
    try {
      parsedJson = JSON.parse(text);
    } catch {
      // not JSON
    }

    // Cleanup: delete the test user if creation succeeded.
    if (res.ok && typeof parsedJson.user_id === "string") {
      await supabaseAdmin.auth.admin.deleteUser(parsedJson.user_id);
    }

    return {
      status: res.status,
      bodyText: text,
      testEmail,
    };
  });

export const getRecentSyncedUsers = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context.userId);
    const { data, error } = await supabaseAdmin
      .from("profiles")
      .select("id, email, full_name, created_at")
      .order("created_at", { ascending: false })
      .limit(20);
    if (error) throw new Error(error.message);

    const ids = (data ?? []).map((u) => u.id);
    const rolesByUser = new Map<string, string[]>();
    if (ids.length) {
      const { data: roles, error: rolesErr } = await supabaseAdmin
        .from("user_roles")
        .select("user_id, role")
        .in("user_id", ids);
      if (rolesErr) throw new Error(rolesErr.message);
      for (const r of roles ?? []) {
        const list = rolesByUser.get(r.user_id) ?? [];
        list.push(r.role);
        rolesByUser.set(r.user_id, list);
      }
    }

    return {
      users: (data ?? []).map((u) => ({
        id: u.id,
        email: u.email,
        full_name: u.full_name,
        created_at: u.created_at,
        roles: rolesByUser.get(u.id) ?? [],
      })),
    };
  });
