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

export const adminSetManagerRole = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z.object({ user_id: z.string().uuid(), make_manager: z.boolean() }).parse(input),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context.userId);
    if (data.make_manager) {
      const { error } = await supabaseAdmin
        .from("user_roles")
        .upsert({ user_id: data.user_id, role: "manager" }, { onConflict: "user_id,role" });
      if (error) throw new Error(error.message);
    } else {
      const { error } = await supabaseAdmin
        .from("user_roles")
        .delete()
        .eq("user_id", data.user_id)
        .eq("role", "manager");
      if (error) throw new Error(error.message);
      // Also clear their manager_groups so revoking the role fully removes scope
      await supabaseAdmin.from("manager_groups").delete().eq("user_id", data.user_id);
    }
    return { ok: true };
  });

export const adminSetManagerGroups = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z
      .object({
        user_id: z.string().uuid(),
        group_ids: z.array(z.string().uuid()).max(200),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context.userId);
    const { data: existing, error: e1 } = await supabaseAdmin
      .from("manager_groups")
      .select("group_id")
      .eq("user_id", data.user_id);
    if (e1) throw new Error(e1.message);
    const have = new Set((existing ?? []).map((r) => r.group_id));
    const want = new Set(data.group_ids);
    const toAdd = [...want].filter((g) => !have.has(g));
    const toRemove = [...have].filter((g) => !want.has(g));
    if (toAdd.length) {
      const { error } = await supabaseAdmin
        .from("manager_groups")
        .insert(toAdd.map((group_id) => ({ user_id: data.user_id, group_id })));
      if (error) throw new Error(error.message);
    }
    if (toRemove.length) {
      const { error } = await supabaseAdmin
        .from("manager_groups")
        .delete()
        .eq("user_id", data.user_id)
        .in("group_id", toRemove);
      if (error) throw new Error(error.message);
    }
    return { ok: true };
  });
