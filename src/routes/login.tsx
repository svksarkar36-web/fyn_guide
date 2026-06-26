import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useT } from "@/lib/i18n";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card } from "@/components/ui/card";
import { toast } from "sonner";
import fynLogo from "@/assets/fyn-logo.webp";

export const Route = createFileRoute("/login")({
  component: LoginPage,
});

function LoginPage() {
  const navigate = useNavigate();
  const { t } = useT();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!email.toLowerCase().endsWith("@fynmobility.com")) {
      toast.error(t("auth_only_fynmobility"));
      return;
    }
    setLoading(true);
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    setLoading(false);
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success(t("login_welcome_back"));
    navigate({ to: "/learning" });
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-background to-accent/30 p-4">
      <Card className="w-full max-w-md p-8">
        <div className="mb-6 flex items-center gap-3">
          <img src={fynLogo} alt="Fyn Guide" className="h-10 w-auto" />
          <div>
            <h1 className="text-2xl font-bold">Fyn Guide</h1>
            <p className="text-xs text-muted-foreground">{t("auth_tagline")}</p>
          </div>
        </div>
        <h2 className="mb-1 text-xl font-semibold">{t("login_title")}</h2>
        <p className="mb-6 text-sm text-muted-foreground">{t("login_subtitle")}</p>
        <form onSubmit={onSubmit} className="space-y-4">
          <div>
            <Label htmlFor="email">{t("auth_email")}</Label>
            <Input id="email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder={t("auth_email_placeholder")} />
          </div>
          <div>
            <div className="flex items-center justify-between">
              <Label htmlFor="password">{t("auth_password")}</Label>
              <Link to="/forgot-password" className="text-xs text-primary hover:underline">
                {t("login_forgot")}
              </Link>
            </div>
            <Input id="password" type="password" required value={password} onChange={(e) => setPassword(e.target.value)} />
          </div>
          <Button type="submit" className="w-full" disabled={loading}>
            {loading ? t("login_submitting") : t("login_submit")}
          </Button>
        </form>
        <p className="mt-6 text-center text-sm text-muted-foreground">
          {t("login_new_here")}{" "}
          <Link to="/signup" className="font-medium text-primary hover:underline">
            {t("login_create_account")}
          </Link>
        </p>
      </Card>
    </div>
  );
}
