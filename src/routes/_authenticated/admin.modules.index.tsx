import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth-context";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter } from "@/components/ui/dialog";
import { Plus, BookOpen, Trash2, ArrowRight } from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/admin/modules/")({
  component: ModulesPage,
});

type Module = { id: string; name: string; description: string | null; created_at: string; created_by: string | null };

function ModulesPage() {
  const { user: me, isAdmin } = useAuth();
  const navigate = useNavigate({ from: "/admin/modules" });
  const [modules, setModules] = useState<Module[]>([]);
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");

  const load = async () => {
    const { data } = await supabase.from("modules").select("*").order("created_at", { ascending: false });
    setModules(data ?? []);
  };
  useEffect(() => { load(); }, []);

  const create = async () => {
    if (!name.trim()) return;
    const { error } = await supabase.from("modules").insert({ name: name.trim(), description: description.trim() || null });
    if (error) return toast.error(error.message);
    toast.success("Module created");
    setName(""); setDescription(""); setOpen(false);
    load();
  };

  const remove = async (id: string) => {
    if (!confirm("Delete this module and all its videos?")) return;
    const { error } = await supabase.from("modules").delete().eq("id", id);
    if (error) return toast.error(error.message);
    toast.success("Module deleted");
    load();
  };

  return (
    <div>
      <div className="mb-6 flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">Modules</h1>
          <p className="text-muted-foreground">Training modules and their videos</p>
        </div>
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger asChild>
            <Button><Plus className="mr-1 h-4 w-4" /> New Module</Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader><DialogTitle>New Module</DialogTitle></DialogHeader>
            <div className="space-y-3">
              <div><Label>Name</Label><Input value={name} onChange={(e) => setName(e.target.value)} /></div>
              <div><Label>Description</Label><Textarea value={description} onChange={(e) => setDescription(e.target.value)} /></div>
            </div>
            <DialogFooter><Button onClick={create}>Create</Button></DialogFooter>
          </DialogContent>
        </Dialog>
      </div>
      {modules.length === 0 ? (
        <Card className="p-10 text-center text-muted-foreground">No modules yet. Create your first one.</Card>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {modules.map((m) => (
            <div
              key={m.id}
              className="group relative"
              onClick={() => navigate({ to: "/admin/modules/$id", params: { id: m.id } })}
              role="link"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  navigate({ to: "/admin/modules/$id", params: { id: m.id } });
                }
              }}
            >
              <Link
                to="/admin/modules/$id"
                params={{ id: m.id }}
                className="block h-full rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                onClick={(e) => e.stopPropagation()}
              >
                <Card className="h-full cursor-pointer p-5 transition hover:border-primary hover:shadow-md">
                  <BookOpen className="mb-3 h-7 w-7 text-primary" />
                  <h3 className="mb-1 pr-8 font-semibold group-hover:text-primary">{m.name}</h3>
                  <p className="line-clamp-2 text-sm text-muted-foreground">{m.description || "No description"}</p>
                  <span className="mt-4 inline-flex items-center gap-1 text-sm font-medium text-primary">
                    Open module <ArrowRight className="h-3.5 w-3.5" />
                  </span>
                </Card>
              </Link>
              {(isAdmin || m.created_by === me?.id) && (
                <button
                  onClick={(e) => { e.preventDefault(); e.stopPropagation(); remove(m.id); }}
                  className="absolute right-3 top-3 z-10 text-muted-foreground opacity-0 transition group-hover:opacity-100 hover:text-destructive"
                  aria-label="Delete module"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
