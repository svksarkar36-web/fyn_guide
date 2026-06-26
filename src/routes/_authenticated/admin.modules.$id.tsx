import { createFileRoute, Outlet } from "@tanstack/react-router";

export const Route = createFileRoute("/_authenticated/admin/modules/$id")({
  component: ModuleDetailLayout,
});

function ModuleDetailLayout() {
  return <Outlet />;
}