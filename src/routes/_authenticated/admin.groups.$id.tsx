import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { ArrowLeft } from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/admin/groups/$id")({
  component: GroupDetailPage,
});

type Group = { id: string; name: string; description: string | null };
type Profile = { id: string; email: string; full_name: string | null };
type Membership = {
  id: string;
  user_id: string;
  group_id: string;
  profiles: Profile | null;
};

function GroupDetailPage() {
  const { id } = Route.useParams();
  const navigate = useNavigate();
  const [group, setGroup] = useState<Group | null>(null);
  const [members, setMembers] = useState<Membership[]>([]);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    const [g, m] = await Promise.all([
      supabase.from("groups").select("*").eq("id", id).maybeSingle(),
      supabase
        .from("user_groups")
        .select("id, user_id, group_id")
        .eq("group_id", id),
    ]);

    if (g.error) toast.error(g.error.message);
    if (m.error) toast.error(m.error.message);

    const memberships = m.data ?? [];
    const userIds = memberships.map((member) => member.user_id);
    const profilesById = new Map<string, Profile>();

    if (userIds.length > 0) {
      const { data: profiles, error } = await supabase
        .from("profiles")
        .select("id, email, full_name")
        .in("id", userIds);

      if (error) toast.error(error.message);
      (profiles ?? []).forEach((profile) => profilesById.set(profile.id, profile));
    }

    setGroup((g.data as Group | null) ?? null);
    setMembers(
      memberships.map((membership) => ({
        ...membership,
        profiles: profilesById.get(membership.user_id) ?? null,
      })),
    );
    setLoading(false);
  };
  useEffect(() => {
    load();
  }, [id]);

  if (loading) {
    return <div className="text-muted-foreground">Loading…</div>;
  }
  if (!group) {
    return (
      <div className="space-y-4">
        <Button variant="ghost" size="sm" asChild>
          <Link to="/admin/groups">
            <ArrowLeft className="mr-1 h-4 w-4" /> Back to groups
          </Link>
        </Button>
        <Card className="p-10 text-center text-muted-foreground">Group not found</Card>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <Button
          variant="ghost"
          size="sm"
          onClick={() => navigate({ to: "/admin/groups" })}
          className="mb-3"
        >
          <ArrowLeft className="mr-1 h-4 w-4" /> Back to groups
        </Button>
        <div className="flex items-start justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold">{group.name}</h1>
            {group.description && (
              <p className="text-muted-foreground">{group.description}</p>
            )}
          </div>
          <Badge variant="secondary" className="text-sm">
            {members.length} {members.length === 1 ? "user" : "users"}
          </Badge>
        </div>
      </div>

      <Card className="p-5">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="font-semibold">Members</h2>
          <Badge variant="secondary">
            {members.length} {members.length === 1 ? "user" : "users"}
          </Badge>
        </div>

        {members.length === 0 ? (
          <div className="py-8 text-center text-sm text-muted-foreground">
            No members yet
          </div>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Name</TableHead>
                <TableHead>Email</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {members.map((m) => (
                <TableRow key={m.id}>
                  <TableCell>{m.profiles?.full_name || "—"}</TableCell>
                  <TableCell>{m.profiles?.email || m.user_id}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Card>
    </div>
  );
}
