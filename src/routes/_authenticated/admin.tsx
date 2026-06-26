import { createFileRoute, Link, Outlet, useNavigate, useRouterState } from "@tanstack/react-router";
import { useEffect } from "react";
import { useAuth } from "@/lib/auth-context";
import { LayoutDashboard, BookOpen, Users, Layers, ClipboardList, BarChart3, FileSpreadsheet, UserCog, ShieldAlert } from "lucide-react";

export const Route = createFileRoute("/_authenticated/admin")({
  component: AdminLayout,
});

const tabs = [
  { to: "/admin", label: "Dashboard", icon: LayoutDashboard, exact: true, managerOk: true },
  { to: "/admin/modules", label: "Modules", icon: BookOpen, exact: false, managerOk: true },
  { to: "/admin/users", label: "Users", icon: Users, exact: false, managerOk: true },
  { to: "/admin/groups", label: "Groups", icon: Layers, exact: false, managerOk: false },
  { to: "/admin/managers", label: "Managers", icon: UserCog, exact: false, managerOk: false },
  { to: "/admin/assignments", label: "Assignments", icon: ClipboardList, exact: false, managerOk: true },
  { to: "/admin/probation", label: "Probation", icon: ShieldAlert, exact: false, managerOk: true },
  { to: "/admin/progress", label: "Progress", icon: BarChart3, exact: false, managerOk: true },
  { to: "/admin/user-sync", label: "User Sync", icon: FileSpreadsheet, exact: false, managerOk: false },
] as const;

function AdminLayout() {
  const { isAdmin, isManager, loading } = useAuth();
  const navigate = useNavigate();
  const pathname = useRouterState({ select: (s) => s.location.pathname });

  useEffect(() => {
    if (!loading && !isAdmin && !isManager) navigate({ to: "/learning" });
  }, [loading, isAdmin, isManager, navigate]);

  if (loading || (!isAdmin && !isManager)) return <p className="text-muted-foreground">Checking permissions…</p>;

  const visibleTabs = tabs.filter((t) => isAdmin || t.managerOk);

  return (
    <div>
      <div className="mb-6 flex flex-wrap gap-1 border-b">
        {visibleTabs.map((t) => {
          const active = t.exact ? pathname === t.to : pathname.startsWith(t.to);
          return (
            <Link
              key={t.to}
              to={t.to}
              className={`-mb-px inline-flex items-center gap-2 border-b-2 px-3 py-2 text-sm font-medium ${
                active ? "border-primary text-primary" : "border-transparent text-muted-foreground hover:text-foreground"
              }`}
            >
              <t.icon className="h-4 w-4" /> {t.label}
            </Link>
          );
        })}
      </div>
      <Outlet />
    </div>
  );
}
