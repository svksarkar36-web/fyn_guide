import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Plus, Trash2, Users, ArrowRight } from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/admin/groups/")({
  component: GroupsPage,
});

type Group = { id: string; name: string; description: string | null };

function GroupsPage() {
  const navigate = useNavigate();
  const [groups, setGroups] = useState<Group[]>([]);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [desc, setDesc] = useState("");

  const load = async () => {
    const [g, m] = await Promise.all([
      supabase.from("groups").select("*").order("name"),
      supabase.from("user_groups").select("group_id"),
    ]);
    setGroups(g.data ?? []);
    const c: Record<string, number> = {};
    (m.data ?? []).forEach((r: { group_id: string }) => {
      c[r.group_id] = (c[r.group_id] ?? 0) + 1;
    });
    setCounts(c);
  };
  useEffect(() => {
    load();
  }, []);

  const create = async () => {
    if (!name.trim()) return;
    const { error } = await supabase
      .from("groups")
      .insert({ name: name.trim(), description: desc.trim() || null });
    if (error) return toast.error(error.message);
    toast.success("Group created");
    setName("");
    setDesc("");
    setOpen(false);
    load();
  };

  const removeGroup = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!confirm("Delete this group?")) return;
    const { error } = await supabase.from("groups").delete().eq("id", id);
    if (error) return toast.error(error.message);
    load();
  };

  return (
    <div>
      <div className="mb-6 flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">Groups</h1>
          <p className="text-muted-foreground">
            Bundle users for auto-assignment of modules
          </p>
        </div>
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger asChild>
            <Button>
              <Plus className="mr-1 h-4 w-4" /> New Group
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>New Group</DialogTitle>
            </DialogHeader>
            <div className="space-y-3">
              <div>
                <Label>Name</Label>
                <Input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Engineering"
                />
              </div>
              <div>
                <Label>Description</Label>
                <Textarea value={desc} onChange={(e) => setDesc(e.target.value)} />
              </div>
            </div>
            <DialogFooter>
              <Button onClick={create}>Create</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>

      {groups.length === 0 ? (
        <Card className="p-10 text-center text-muted-foreground">No groups yet</Card>
      ) : (
        <div className="space-y-3">
          {groups.map((g) => {
            const count = counts[g.id] ?? 0;
            return (
              <Card
                key={g.id}
                role="button"
                tabIndex={0}
                onClick={() =>
                  navigate({ to: "/admin/groups/$id", params: { id: g.id } })
                }
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    navigate({ to: "/admin/groups/$id", params: { id: g.id } });
                  }
                }}
                className="cursor-pointer p-5 transition-colors hover:bg-accent/40"
              >
                <div className="flex items-start justify-between gap-4">
                  <div className="min-w-0">
                    <h3 className="font-semibold">{g.name}</h3>
                    {g.description && (
                      <p className="text-sm text-muted-foreground">{g.description}</p>
                    )}
                    <div className="mt-2 inline-flex items-center gap-1.5 text-sm text-muted-foreground">
                      <Users className="h-4 w-4" />
                      {count} {count === 1 ? "user" : "users"} assigned
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={(e) => {
                        e.stopPropagation();
                        navigate({
                          to: "/admin/groups/$id",
                          params: { id: g.id },
                        });
                      }}
                    >
                      View group <ArrowRight className="ml-1 h-3 w-3" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={(e) => removeGroup(g.id, e)}
                      className="text-destructive hover:text-destructive"
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
