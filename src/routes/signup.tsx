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

export const Route = createFileRoute("/signup")({
  component: SignupPage,
});

function SignupPage() {
  const navigate = useNavigate();
  const { t } = useT();
  const [email, setEmail] = useState("");
  const [fullName, setFullName] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!email.toLowerCase().endsWith("@fynmobility.com")) {
      toast.error(t("auth_only_fynmobility"));
      return;
    }
    if (password.length < 8) {
      toast.error(t("signup_password_too_short"));
      return;
    }
    setLoading(true);
    const { error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        emailRedirectTo: `${window.location.origin}/`,
        data: { full_name: fullName },
      },
    });
    setLoading(false);
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success(t("signup_success"));
    navigate({ to: "/login" });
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
        <h2 className="mb-1 text-xl font-semibold">{t("signup_title")}</h2>
        <p className="mb-6 text-sm text-muted-foreground">{t("signup_subtitle")}</p>
        <form onSubmit={onSubmit} className="space-y-4">
          <div>
            <Label htmlFor="name">{t("signup_full_name")}</Label>
            <Input id="name" required value={fullName} onChange={(e) => setFullName(e.target.value)} />
          </div>
          <div>
            <Label htmlFor="email">{t("auth_email")}</Label>
            <Input id="email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder={t("auth_email_placeholder")} />
          </div>
          <div>
            <Label htmlFor="password">{t("auth_password")}</Label>
            <Input id="password" type="password" required value={password} onChange={(e) => setPassword(e.target.value)} />
          </div>
          <Button type="submit" className="w-full" disabled={loading}>
            {loading ? t("signup_submitting") : t("signup_submit")}
          </Button>
        </form>
        <p className="mt-6 text-center text-sm text-muted-foreground">
          {t("signup_have_account")}{" "}
          <Link to="/login" className="font-medium text-primary hover:underline">
            {t("signup_sign_in")}
          </Link>
        </p>
      </Card>
    </div>
  );
}
