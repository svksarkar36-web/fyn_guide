import { createFileRoute, Link } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useT } from "@/lib/i18n";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card } from "@/components/ui/card";
import { toast } from "sonner";
import fynLogo from "@/assets/fyn-logo.webp";

export const Route = createFileRoute("/forgot-password")({
  component: ForgotPasswordPage,
});

function ForgotPasswordPage() {
  const { t } = useT();
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!email.toLowerCase().endsWith("@fynmobility.com")) {
      toast.error(t("auth_only_fynmobility"));
      return;
    }
    setLoading(true);
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/reset-password`,
    });
    setLoading(false);
    if (error) {
      toast.error(error.message);
      return;
    }
    setSent(true);
    toast.success(t("forgot_sent_toast"));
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
        <h2 className="mb-1 text-xl font-semibold">{t("forgot_title")}</h2>
        <p className="mb-6 text-sm text-muted-foreground">{t("forgot_subtitle")}</p>
        {sent ? (
          <div className="space-y-4 text-center">
            <p className="text-sm text-muted-foreground">
              {t("forgot_sent_body", { email })}
            </p>
            <Link to="/login" className="inline-block text-sm font-medium text-primary hover:underline">
              {t("forgot_back_to_signin")}
            </Link>
          </div>
        ) : (
          <form onSubmit={onSubmit} className="space-y-4">
            <div>
              <Label htmlFor="email">{t("auth_email")}</Label>
              <Input
                id="email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder={t("auth_email_placeholder")}
              />
            </div>
            <Button type="submit" className="w-full" disabled={loading}>
              {loading ? t("forgot_submitting") : t("forgot_submit")}
            </Button>
          </form>
        )}
        <p className="mt-6 text-center text-sm text-muted-foreground">
          <Link to="/login" className="font-medium text-primary hover:underline">
            {t("forgot_back_to_signin")}
          </Link>
        </p>
      </Card>
    </div>
  );
}
