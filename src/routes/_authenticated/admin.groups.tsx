import { createFileRoute, Outlet } from "@tanstack/react-router";

export const Route = createFileRoute("/_authenticated/admin/groups")({
  component: GroupsLayout,
});

function GroupsLayout() {
  return <Outlet />;
}
