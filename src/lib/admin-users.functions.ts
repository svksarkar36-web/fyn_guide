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

const emailSchema = z
  .string()
  .trim()
  .email()
  .max(255)
  .refine((e) => e.toLowerCase().endsWith("@fynmobility.com"), {
    message: "Email must be a @fynmobility.com address",
  });

export const adminCreateUser = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z
      .object({
        email: emailSchema,
        password: z.string().min(8).max(72),
        full_name: z.string().trim().min(1).max(120),
        is_admin: z.boolean().optional().default(false),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context.userId);
    const { data: created, error } = await supabaseAdmin.auth.admin.createUser({
      email: data.email.toLowerCase(),
      password: data.password,
      email_confirm: true,
      user_metadata: { full_name: data.full_name },
    });
    if (error) throw new Error(error.message);
    const newId = created.user!.id;
    // Trigger creates profile + user role; ensure full_name set
    await supabaseAdmin.from("profiles").update({ full_name: data.full_name }).eq("id", newId);
    if (data.is_admin) {
      await supabaseAdmin.from("user_roles").upsert({ user_id: newId, role: "admin" });
    }
    return { id: newId };
  });

export const adminBulkCreateUsers = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z
      .object({
        users: z
          .array(
            z.object({
              email: emailSchema,
              full_name: z.string().trim().min(1).max(120),
              password: z.string().min(8).max(72).optional(),
              is_admin: z.boolean().optional().default(false),
            }),
          )
          .min(1)
          .max(200),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context.userId);
    const results: Array<{
      email: string;
      ok: boolean;
      password?: string;
      error?: string;
    }> = [];
    for (const u of data.users) {
      const email = u.email.toLowerCase();
      const password = u.password ?? generatePassword();
      try {
        const { data: created, error } = await supabaseAdmin.auth.admin.createUser({
          email,
          password,
          email_confirm: true,
          user_metadata: { full_name: u.full_name },
        });
        if (error) throw new Error(error.message);
        const newId = created.user!.id;
        await supabaseAdmin.from("profiles").update({ full_name: u.full_name }).eq("id", newId);
        if (u.is_admin) {
          await supabaseAdmin.from("user_roles").upsert({ user_id: newId, role: "admin" });
        }
        results.push({ email, ok: true, password });
      } catch (e) {
        results.push({ email, ok: false, error: (e as Error).message });
      }
    }
    return { results };
  });

function generatePassword(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789";
  let out = "";
  const bytes = new Uint8Array(14);
  crypto.getRandomValues(bytes);
  for (const b of bytes) out += chars[b % chars.length];
  return out;
}

export const adminUpdateUser = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z
      .object({
        user_id: z.string().uuid(),
        full_name: z.string().trim().min(1).max(120).optional(),
        email: emailSchema.optional(),
        password: z.string().min(8).max(72).optional(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context.userId);
    const authUpdate: { email?: string; password?: string } = {};
    if (data.email) authUpdate.email = data.email.toLowerCase();
    if (data.password) authUpdate.password = data.password;
    if (Object.keys(authUpdate).length) {
      const { error } = await supabaseAdmin.auth.admin.updateUserById(data.user_id, authUpdate);
      if (error) throw new Error(error.message);
    }
    const profileUpdate: { full_name?: string; email?: string } = {};
    if (data.full_name !== undefined) profileUpdate.full_name = data.full_name;
    if (data.email) profileUpdate.email = data.email.toLowerCase();
    if (Object.keys(profileUpdate).length) {
      const { error } = await supabaseAdmin.from("profiles").update(profileUpdate).eq("id", data.user_id);
      if (error) throw new Error(error.message);
    }
    return { ok: true };
  });

export const adminDeleteUser = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ user_id: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    await assertAdmin(context.userId);
    if (data.user_id === context.userId) throw new Error("You cannot delete your own account");
    const { error } = await supabaseAdmin.auth.admin.deleteUser(data.user_id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const adminSetRole = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z.object({ user_id: z.string().uuid(), make_admin: z.boolean() }).parse(input),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context.userId);
    if (data.make_admin) {
      const { error } = await supabaseAdmin
        .from("user_roles")
        .upsert({ user_id: data.user_id, role: "admin" }, { onConflict: "user_id,role" });
      if (error) throw new Error(error.message);
    } else {
      if (data.user_id === context.userId) throw new Error("You cannot remove your own admin role");
      const { error } = await supabaseAdmin
        .from("user_roles")
        .delete()
        .eq("user_id", data.user_id)
        .eq("role", "admin");
      if (error) throw new Error(error.message);
    }
    return { ok: true };
  });

export const adminSetUserGroups = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z
      .object({
        user_id: z.string().uuid(),
        group_ids: z.array(z.string().uuid()).max(100),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context.userId);
    const { data: existing, error: e1 } = await supabaseAdmin
      .from("user_groups")
      .select("group_id")
      .eq("user_id", data.user_id);
    if (e1) throw new Error(e1.message);
    const have = new Set((existing ?? []).map((r) => r.group_id));
    const want = new Set(data.group_ids);
    const toAdd = [...want].filter((g) => !have.has(g));
    const toRemove = [...have].filter((g) => !want.has(g));
    if (toAdd.length) {
      const { error } = await supabaseAdmin
        .from("user_groups")
        .insert(toAdd.map((group_id) => ({ user_id: data.user_id, group_id })));
      if (error) throw new Error(error.message);
    }
    if (toRemove.length) {
      const { error } = await supabaseAdmin
        .from("user_groups")
        .delete()
        .eq("user_id", data.user_id)
        .in("group_id", toRemove);
      if (error) throw new Error(error.message);
    }
    return { ok: true };
  });
