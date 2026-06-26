import { createFileRoute, Outlet } from "@tanstack/react-router";

export const Route = createFileRoute("/_authenticated/admin/modules")({
  component: ModulesLayout,
});

function ModulesLayout() {
  return <Outlet />;
}