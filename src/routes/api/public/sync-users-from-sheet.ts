import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { timingSafeEqual } from "crypto";
import { supabaseAdmin } from "@/integrations/supabase/client.server";

const bodySchema = z.object({
  email: z
    .string()
    .trim()
    .email()
    .max(255)
    .refine((e) => e.toLowerCase().endsWith("@fynmobility.com"), {
      message: "Email must be a @fynmobility.com address",
    }),
  full_name: z.string().trim().min(1).max(120),
  role: z.enum(["admin", "user"]).default("user"),
});

function generatePassword(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789!@#$%";
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  let out = "";
  for (const b of bytes) out += chars[b % chars.length];
  return out;
}

function checkSecret(provided: string | null): boolean {
  const expected = process.env.SYNC_SECRET_KEY;
  if (!expected || !provided) return false;
  const a = Buffer.from(provided);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

export const Route = createFileRoute("/api/public/sync-users-from-sheet")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        if (!checkSecret(request.headers.get("x-sync-secret"))) {
          return json({ success: false, error: "Unauthorized" }, 401);
        }

        let raw: unknown;
        try {
          raw = await request.json();
        } catch {
          return json({ success: false, error: "Invalid JSON body" }, 400);
        }

        const parsed = bodySchema.safeParse(raw);
        if (!parsed.success) {
          return json(
            { success: false, error: parsed.error.issues.map((i) => i.message).join("; ") },
            400,
          );
        }

        const { email, full_name, role } = parsed.data;
        const normalizedEmail = email.toLowerCase();
        const password = generatePassword();

        const { data: created, error: createErr } = await supabaseAdmin.auth.admin.createUser({
          email: normalizedEmail,
          password,
          email_confirm: true,
          user_metadata: { full_name },
        });

        if (createErr || !created?.user) {
          return json(
            { success: false, error: createErr?.message ?? "Failed to create user" },
            400,
          );
        }

        const userId = created.user.id;

        // Trigger seeds profiles + default user role; ensure full_name is set.
        const { error: profileErr } = await supabaseAdmin
          .from("profiles")
          .update({ full_name })
          .eq("id", userId);
        if (profileErr) {
          return json({ success: false, error: profileErr.message }, 500);
        }

        if (role === "admin") {
          const { error: roleErr } = await supabaseAdmin
            .from("user_roles")
            .upsert({ user_id: userId, role: "admin" }, { onConflict: "user_id,role" });
          if (roleErr) {
            return json({ success: false, error: roleErr.message }, 500);
          }
        }

        return json({ success: true, user_id: userId, password });
      },

      OPTIONS: async () =>
        new Response(null, {
          status: 204,
          headers: {
            "access-control-allow-origin": "*",
            "access-control-allow-methods": "POST, OPTIONS",
            "access-control-allow-headers": "content-type, x-sync-secret",
          },
        }),
    },
  },
});
