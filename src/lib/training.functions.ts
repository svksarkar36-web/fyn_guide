import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

type SupabaseAdminClient = {
  from: (table: string) => any;
};

async function assertAdminOrManager(supabaseAdmin: SupabaseAdminClient, userId: string) {
  const { data, error } = await supabaseAdmin
    .from("user_roles")
    .select("role")
    .eq("user_id", userId)
    .in("role", ["admin", "manager"]);
  if (error) throw new Error(error.message);
  if (!data || data.length === 0) throw new Error("Forbidden: admin or manager only");
  return {
    isAdmin: data.some((r: { role: string }) => r.role === "admin"),
    isManager: data.some((r: { role: string }) => r.role === "manager"),
  };
}

async function assertManagerCanSeeUser(
  supabaseAdmin: SupabaseAdminClient,
  callerId: string,
  targetUserId: string,
) {
  const { isAdmin } = await assertAdminOrManager(supabaseAdmin, callerId);
  if (isAdmin) return;
  const { data: targetGroups, error: targetGroupsError } = await supabaseAdmin
    .from("user_groups")
    .select("group_id")
    .eq("user_id", targetUserId);
  if (targetGroupsError) throw new Error(targetGroupsError.message);

  const targetGroupIds = (targetGroups ?? []).map((row: { group_id: string }) => row.group_id);
  if (targetGroupIds.length === 0) {
    throw new Error("Forbidden: target user is not in your managed groups");
  }

  const { data: managedGroups, error } = await supabaseAdmin
    .from("manager_groups")
    .select("group_id")
    .eq("user_id", callerId)
    .in("group_id", targetGroupIds)
    .limit(1);
  if (error) throw new Error(error.message);
  if (!managedGroups || managedGroups.length === 0) {
    throw new Error("Forbidden: target user is not in your managed groups");
  }
}

// ============ PROBATION ============

export const startProbation = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z
      .object({
        user_id: z.string().uuid(),
        month1_module_id: z.string().uuid(),
        month2_module_id: z.string().uuid(),
        month3_module_id: z.string().uuid(),
        start_date: z.string().optional(), // ISO date
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    await assertManagerCanSeeUser(supabaseAdmin, context.userId, data.user_id);
    const start = data.start_date ? new Date(data.start_date) : new Date();
    const startIso = start.toISOString().slice(0, 10);
    const addDays = (n: number) => {
      const d = new Date(start);
      d.setDate(d.getDate() + n);
      return d.toISOString().slice(0, 10);
    };

    // Check no existing track
    const { data: existing } = await supabaseAdmin
      .from("probation_tracks")
      .select("id")
      .eq("user_id", data.user_id)
      .maybeSingle();
    if (existing) throw new Error("User is already on a probation track");

    // Insert probation track
    const { data: track, error: tErr } = await supabaseAdmin
      .from("probation_tracks")
      .insert({
        user_id: data.user_id,
        probation_start_date: startIso,
        current_month: 1,
        month1_module_id: data.month1_module_id,
        month2_module_id: data.month2_module_id,
        month3_module_id: data.month3_module_id,
        created_by: context.userId,
      })
      .select("id")
      .single();
    if (tErr) throw new Error(tErr.message);

    // Insert 3 enrollments (archive any prior active ones for same module)
    const months = [
      { module_id: data.month1_module_id, month: 1, unlock: startIso },
      { module_id: data.month2_module_id, month: 2, unlock: addDays(31) },
      { module_id: data.month3_module_id, month: 3, unlock: addDays(61) },
    ];

    for (const m of months) {
      await supabaseAdmin
        .from("module_assignments")
        .update({ attempt_status: "archived" })
        .eq("user_id", data.user_id)
        .eq("module_id", m.module_id)
        .eq("attempt_status", "active");

      const { error } = await supabaseAdmin.from("module_assignments").insert({
        user_id: data.user_id,
        module_id: m.module_id,
        training_type: `probation_m${m.month}` as
          | "probation_m1"
          | "probation_m2"
          | "probation_m3",
        probation_month: m.month,
        probation_start_date: startIso,
        unlock_date: m.unlock,
        attempt_number: 1,
        attempt_status: "active",
      });
      if (error) throw new Error(error.message);
    }

    return { ok: true, track_id: track.id };
  });

export const endProbation = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ user_id: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    await assertManagerCanSeeUser(supabaseAdmin, context.userId, data.user_id);
    const { error } = await supabaseAdmin
      .from("probation_tracks")
      .delete()
      .eq("user_id", data.user_id);
    if (error) throw new Error(error.message);
    // Archive probation enrollments
    await supabaseAdmin
      .from("module_assignments")
      .update({ attempt_status: "archived" })
      .eq("user_id", data.user_id)
      .in("training_type", ["probation_m1", "probation_m2", "probation_m3"])
      .eq("attempt_status", "active");
    return { ok: true };
  });

// ============ RETRAINING ============

export const retrainUserModule = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z.object({ user_id: z.string().uuid(), module_id: z.string().uuid() }).parse(input),
  )
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    await assertManagerCanSeeUser(supabaseAdmin, context.userId, data.user_id);
    const { data: active, error: fErr } = await supabaseAdmin
      .from("module_assignments")
      .select("id, attempt_number, training_type, deadline, probation_month, probation_start_date")
      .eq("user_id", data.user_id)
      .eq("module_id", data.module_id)
      .eq("attempt_status", "active")
      .maybeSingle();
    if (fErr) throw new Error(fErr.message);
    if (!active) throw new Error("No active enrollment to retrain");

    // Archive previous
    const { error: aErr } = await supabaseAdmin
      .from("module_assignments")
      .update({ attempt_status: "archived" })
      .eq("id", active.id);
    if (aErr) throw new Error(aErr.message);

    // Insert new attempt
    const { data: created, error: iErr } = await supabaseAdmin
      .from("module_assignments")
      .insert({
        user_id: data.user_id,
        module_id: data.module_id,
        attempt_number: (active.attempt_number ?? 1) + 1,
        attempt_status: "active",
        training_type: active.training_type,
        deadline: active.deadline,
        probation_month: active.probation_month,
        probation_start_date: active.probation_start_date,
      })
      .select("id, attempt_number")
      .single();
    if (iErr) throw new Error(iErr.message);

    // Reset video progress for this module's videos (this user)
    const { data: vids } = await supabaseAdmin
      .from("videos")
      .select("id")
      .eq("module_id", data.module_id);
    const videoIds = (vids ?? []).map((v: { id: string }) => v.id);
    if (videoIds.length) {
      await supabaseAdmin
        .from("video_progress")
        .delete()
        .eq("user_id", data.user_id)
        .in("video_id", videoIds);
    }

    return { ok: true, attempt_number: created.attempt_number };
  });

// ============ AD-HOC ============

export const createAdhocAssignment = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z
      .object({
        module_id: z.string().uuid(),
        user_ids: z.array(z.string().uuid()).default([]),
        group_ids: z.array(z.string().uuid()).default([]),
        deadline: z.string().min(1), // YYYY-MM-DD, required
      })
      .refine((v) => v.user_ids.length + v.group_ids.length > 0, {
        message: "At least one user or group required",
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    await assertAdminOrManager(supabaseAdmin, context.userId);
    const now = new Date().toISOString();

    const userRows = data.user_ids.map((uid) => ({
      user_id: uid,
      group_id: null,
      module_id: data.module_id,
      training_type: "adhoc" as const,
      deadline: data.deadline,
      due_date: data.deadline,
      notified_at: now,
      attempt_number: 1,
      attempt_status: "active" as const,
    }));
    const groupRows = data.group_ids.map((gid) => ({
      user_id: null,
      group_id: gid,
      module_id: data.module_id,
      training_type: "adhoc" as const,
      deadline: data.deadline,
      due_date: data.deadline,
      notified_at: now,
      attempt_number: 1,
      attempt_status: "active" as const,
    }));

    // For user rows: archive prior active for same module
    for (const r of userRows) {
      await supabaseAdmin
        .from("module_assignments")
        .update({ attempt_status: "archived" })
        .eq("user_id", r.user_id)
        .eq("module_id", r.module_id)
        .eq("attempt_status", "active");
    }

    const rows = [...userRows, ...groupRows];
    if (rows.length) {
      const { error } = await supabaseAdmin.from("module_assignments").insert(rows);
      if (error) throw new Error(error.message);
    }

    return { ok: true, count: rows.length };
  });

// ============ ASSIGNMENT SUBMISSIONS ============

export const recordAssignmentSubmission = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z
      .object({
        enrollment_id: z.string().uuid(),
        file_url: z.string().min(1),
        file_name: z.string().min(1).max(255),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    // Fetch enrollment, ensure belongs to caller
    const { data: enr, error: eErr } = await supabaseAdmin
      .from("module_assignments")
      .select("id, user_id, module_id, attempt_number, attempt_status")
      .eq("id", data.enrollment_id)
      .single();
    if (eErr) throw new Error(eErr.message);
    if (enr.user_id !== context.userId)
      throw new Error("Forbidden: enrollment does not belong to you");
    if (enr.attempt_status !== "active")
      throw new Error("This attempt is no longer active");

    const { error } = await supabaseAdmin.from("assignment_submissions").insert({
      enrollment_id: enr.id,
      user_id: context.userId,
      module_id: enr.module_id,
      attempt_number: enr.attempt_number,
      file_url: data.file_url,
      file_name: data.file_name,
    });
    if (error) throw new Error(error.message);
    return { ok: true };
  });
