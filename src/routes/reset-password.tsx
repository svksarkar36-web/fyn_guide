import { createFileRoute, Link } from "@tanstack/react-router";
import { useState, useEffect, type FormEvent } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useT } from "@/lib/i18n";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card } from "@/components/ui/card";
import { toast } from "sonner";
import fynLogo from "@/assets/fyn-logo.webp";

export const Route = createFileRoute("/reset-password")({
  component: ResetPasswordPage,
});

function ResetPasswordPage() {
  const { t } = useT();
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [valid, setValid] = useState(false);

  useEffect(() => {
    const hash = window.location.hash;
    setValid(hash.includes("type=recovery"));
  }, []);

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (password !== confirmPassword) {
      toast.error(t("reset_mismatch"));
      return;
    }
    if (password.length < 6) {
      toast.error(t("reset_too_short"));
      return;
    }
    setLoading(true);
    const { error } = await supabase.auth.updateUser({ password });
    setLoading(false);
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success(t("reset_success"));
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
        {valid ? (
          <>
            <h2 className="mb-1 text-xl font-semibold">{t("reset_title")}</h2>
            <p className="mb-6 text-sm text-muted-foreground">{t("reset_subtitle")}</p>
            <form onSubmit={onSubmit} className="space-y-4">
              <div>
                <Label htmlFor="password">{t("reset_new_password")}</Label>
                <Input
                  id="password"
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                />
              </div>
              <div>
                <Label htmlFor="confirmPassword">{t("reset_confirm_password")}</Label>
                <Input
                  id="confirmPassword"
                  type="password"
                  required
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="••••••••"
                />
              </div>
              <Button type="submit" className="w-full" disabled={loading}>
                {loading ? t("reset_submitting") : t("reset_submit")}
              </Button>
            </form>
          </>
        ) : (
          <div className="space-y-4 text-center">
            <h2 className="text-xl font-semibold">{t("reset_invalid_title")}</h2>
            <p className="text-sm text-muted-foreground">{t("reset_invalid_body")}</p>
            <Link to="/forgot-password" className="inline-block text-sm font-medium text-primary hover:underline">
              {t("reset_request_new")}
            </Link>
          </div>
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
