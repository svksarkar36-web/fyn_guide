import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/ui/card";
import { Users, BookOpen, Video } from "lucide-react";

export const Route = createFileRoute("/_authenticated/admin/")({
  component: AdminDashboard,
});

function AdminDashboard() {
  const [stats, setStats] = useState({ users: 0, modules: 0, videos: 0 });

  useEffect(() => {
    (async () => {
      const [u, m, v] = await Promise.all([
        supabase.from("profiles").select("*", { count: "exact", head: true }),
        supabase.from("modules").select("*", { count: "exact", head: true }),
        supabase.from("videos").select("*", { count: "exact", head: true }),
      ]);
      setStats({
        users: u.count ?? 0,
        modules: m.count ?? 0,
        videos: v.count ?? 0,
      });
    })();
  }, []);

  const items = [
    { label: "Total Users", value: stats.users, icon: Users },
    { label: "Modules", value: stats.modules, icon: BookOpen },
    { label: "Videos", value: stats.videos, icon: Video },
  ];

  return (
    <div>
      <h1 className="mb-1 text-2xl font-bold">Admin Dashboard</h1>
      <p className="mb-6 text-muted-foreground">Overview of your training platform</p>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {items.map((s) => (
          <Card key={s.label} className="p-5">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-muted-foreground">{s.label}</p>
                <p className="mt-1 text-3xl font-bold">{s.value}</p>
              </div>
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10 text-primary">
                <s.icon className="h-5 w-5" />
              </div>
            </div>
          </Card>
        ))}
      </div>
    </div>
  );
}
