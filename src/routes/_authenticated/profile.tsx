import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useAuth } from "@/lib/auth-context";
import { supabase } from "@/integrations/supabase/client";
import { useT, LANGUAGES, type LangCode } from "@/lib/i18n";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/profile")({
  component: ProfilePage,
});

function initials(name?: string | null, email?: string | null) {
  const src = (name || email || "?").trim();
  const parts = src.split(/\s+/);
  return ((parts[0]?.[0] ?? "") + (parts[1]?.[0] ?? "")).toUpperCase() || src[0]!.toUpperCase();
}

function ProfilePage() {
  const { user, isAdmin } = useAuth();
  const { t, language, setLanguage } = useT();
  const [loading, setLoading] = useState(true);
  const [savingName, setSavingName] = useState(false);
  const [savingLang, setSavingLang] = useState(false);
  const [sendingReset, setSendingReset] = useState(false);
  const [fullName, setFullName] = useState("");
  const [createdAt, setCreatedAt] = useState<string | null>(null);

  useEffect(() => {
    if (!user) return;
    (async () => {
      const { data, error } = await supabase
        .from("profiles")
        .select("full_name, created_at")
        .eq("id", user.id)
        .maybeSingle();
      if (!error && data) {
        setFullName(data.full_name ?? "");
        setCreatedAt(data.created_at);
      }
      setLoading(false);
    })();
  }, [user]);

  const saveName = async () => {
    if (!user) return;
    setSavingName(true);
    const { error } = await supabase
      .from("profiles")
      .update({ full_name: fullName })
      .eq("id", user.id);
    setSavingName(false);
    error ? toast.error(error.message) : toast.success(t("profile_name_updated"));
  };

  const onLanguageChange = async (next: string) => {
    setSavingLang(true);
    try {
      await setLanguage(next as LangCode);
      toast.success(t("profile_language_saved"));
    } catch (e: unknown) {
      toast.error(e instanceof Error ? e.message : "Error");
    } finally {
      setSavingLang(false);
    }
  };

  const sendPasswordReset = async () => {
    if (!user?.email) return;
    setSendingReset(true);
    const { error } = await supabase.auth.resetPasswordForEmail(user.email, {
      redirectTo: `${window.location.origin}/reset-password`,
    });
    setSendingReset(false);
    error ? toast.error(error.message) : toast.success(t("profile_reset_sent"));
  };

  if (loading) {
    return <div className="text-muted-foreground">{t("common_loading")}</div>;
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold">{t("profile_title")}</h1>
        <p className="text-sm text-muted-foreground">{t("profile_subtitle")}</p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>{t("profile_account_details")}</CardTitle>
          <CardDescription>{t("profile_account_details_desc")}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-center gap-4">
            <Avatar className="h-16 w-16">
              <AvatarFallback className="text-lg">{initials(fullName, user?.email)}</AvatarFallback>
            </Avatar>
            <div className="space-y-1">
              <div className="font-medium">{fullName || user?.email}</div>
              <div className="text-sm text-muted-foreground">{user?.email}</div>
              <div className="flex gap-2">
                <Badge variant={isAdmin ? "default" : "secondary"}>{isAdmin ? t("profile_role_admin") : t("profile_role_user")}</Badge>
                {createdAt && (
                  <span className="text-xs text-muted-foreground">
                    {t("profile_member_since", { date: new Date(createdAt).toLocaleDateString() })}
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="full_name">{t("profile_full_name")}</Label>
            <div className="flex gap-2">
              <Input
                id="full_name"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder={t("profile_full_name_placeholder")}
              />
              <Button onClick={saveName} disabled={savingName}>
                {savingName ? t("profile_saving") : t("profile_save")}
              </Button>
            </div>
          </div>

          <div className="space-y-2">
            <Label>{t("profile_email")}</Label>
            <Input value={user?.email ?? ""} disabled />
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{t("profile_language_card")}</CardTitle>
          <CardDescription>{t("profile_language_card_desc")}</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="space-y-2">
            <Label htmlFor="language">{t("profile_language_label")}</Label>
            <Select value={language} onValueChange={onLanguageChange} disabled={savingLang}>
              <SelectTrigger id="language" className="max-w-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {LANGUAGES.map((l) => (
                  <SelectItem key={l.code} value={l.code}>
                    {l.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <p className="text-xs text-muted-foreground">
              {t("profile_language_helper")}
            </p>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{t("profile_security")}</CardTitle>
          <CardDescription>{t("profile_security_desc")}</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap items-center gap-3">
          <Button onClick={sendPasswordReset} disabled={sendingReset}>
            {sendingReset ? t("profile_sending_reset") : t("profile_send_reset")}
          </Button>
          <Link to="/forgot-password" className="text-sm text-muted-foreground hover:underline">
            {t("profile_forgot_link")}
          </Link>
        </CardContent>
      </Card>
    </div>
  );
}
