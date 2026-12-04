"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { TorqueGridLogo } from "@/components/brand/logo";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { AlertCircle, Loader2 } from "lucide-react";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [needsSetup, setNeedsSetup] = useState(false);
  const [businessName, setBusinessName] = useState("Workshop Management Portal");

  const configured = isSupabaseConfigured();

  useEffect(() => {
    fetch("/api/auth/setup-owner")
      .then((r) => r.json())
      .then((d) => {
        if (!d.initialized) setNeedsSetup(true);
        if (d.business?.business_name) setBusinessName(d.business.business_name);
      })
      .catch(() => {});
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    if (!configured) {
      setError("Supabase environment variables are not configured in .env.local.");
      return;
    }

    setLoading(true);
    try {
      const supabase = createClient();
      const { error: signInErr } = await supabase.auth.signInWithPassword({ email, password });
      if (signInErr) {
        setError(signInErr.message);
        return;
      }
      router.push("/dashboard");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Sign in failed");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-[#0D0F12] text-slate-100 p-4">
      <div className="w-full max-w-md space-y-6">
        <div className="flex justify-center">
          <Link href="/">
            <TorqueGridLogo />
          </Link>
        </div>

        <Card className="bg-[#14171C] border-white/10 text-slate-100">
          <CardHeader>
            <CardTitle className="text-xl">{businessName}</CardTitle>
            <CardDescription className="text-slate-400">
              Sign in with your Owner, Branch Manager, Accountant, Technician, Inventory, or Receptionist credentials.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {!configured && (
              <div className="mb-4 rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-300 flex gap-2">
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                <span>
                  Configure <code>NEXT_PUBLIC_SUPABASE_URL</code>, <code>NEXT_PUBLIC_SUPABASE_ANON_KEY</code>,
                  and <code>SUPABASE_SERVICE_ROLE_KEY</code> in <code>.env.local</code> and run the SQL
                  migrations in <code>supabase/migrations/</code>.
                </span>
              </div>
            )}

            {error && (
              <div className="mb-4 rounded-lg border border-red-500/40 bg-red-500/10 p-3 text-xs text-red-400 flex gap-2">
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="email">Staff Email</Label>
                <Input
                  id="email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="staff@workshop.in"
                  className="bg-[#0D0F12] border-white/15"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="password">Password</Label>
                <Input
                  id="password"
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="bg-[#0D0F12] border-white/15"
                />
              </div>

              <Button type="submit" className="w-full font-semibold" disabled={loading}>
                {loading && <Loader2 className="h-4 w-4 animate-spin" />}
                Sign In to Workshop
              </Button>
            </form>

            {needsSetup && (
              <p className="mt-5 text-center text-xs text-slate-400">
                First-time installation?{" "}
                <Link href="/setup" className="text-primary font-semibold hover:underline">
                  Initialize Business Owner Account
                </Link>
              </p>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
