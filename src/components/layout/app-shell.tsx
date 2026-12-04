"use client";

import React, { createContext, useContext, useEffect, useState, useCallback } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  LayoutDashboard,
  Wrench,
  Users,
  Car,
  Gauge,
  Package,
  Truck,
  ReceiptIndianRupee,
  Wallet,
  CalendarClock,
  Bell,
  Clock4,
  UserCog,
  Building2,
  BarChart3,
  Settings,
  PanelLeftClose,
  PanelLeftOpen,
  Sun,
  Moon,
  LogOut,
  Search,
  Menu,
  X,
  Sparkles,
} from "lucide-react";
import { TorqueGridLogo } from "@/components/brand/logo";
import { useTheme } from "@/components/theme-provider";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { hasPermission, type SessionContext } from "@/lib/auth/rbac";

interface BranchItem {
  id: string;
  name: string;
  code: string;
  city: string | null;
  state_code: string;
  is_headquarters: boolean;
}

interface WorkspaceContextValue {
  session: SessionContext | null;
  branches: BranchItem[];
  selectedBranchId: string;
  setSelectedBranchId: (id: string) => void;
  refreshSession: () => Promise<void>;
  loading: boolean;
}

const WorkspaceContext = createContext<WorkspaceContextValue>({
  session: null,
  branches: [],
  selectedBranchId: "",
  setSelectedBranchId: () => {},
  refreshSession: async () => {},
  loading: true,
});

export function useWorkspace() {
  return useContext(WorkspaceContext);
}

const NAV_GROUPS = [
  {
    label: "Operations",
    items: [
      { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard, perm: "dashboard:read" },
      { href: "/job-cards", label: "Job Cards", icon: Wrench, perm: "job_cards:read" },
      { href: "/alignment", label: "Alignment & Wash", icon: Gauge, perm: "alignment:read" },
      { href: "/appointments", label: "Appointments", icon: CalendarClock, perm: "appointments:read" },
    ],
  },
  {
    label: "CRM & Vehicles",
    items: [
      { href: "/customers", label: "Customers", icon: Users, perm: "customers:read" },
      { href: "/vehicles", label: "Vehicles & History", icon: Car, perm: "vehicles:read" },
      { href: "/services", label: "Services & Pricing", icon: Sparkles, perm: "services:read" },
      { href: "/reminders", label: "Mileage Reminders", icon: Clock4, perm: "reminders:read" },
      { href: "/notifications", label: "WhatsApp & SMS", icon: Bell, perm: "notifications:read" },
    ],
  },
  {
    label: "Stock & Accounts",
    items: [
      { href: "/inventory", label: "Tyres & Inventory", icon: Package, perm: "inventory:read" },
      { href: "/suppliers", label: "Suppliers & Purchases", icon: Truck, perm: "suppliers:read" },
      { href: "/billing", label: "GST & Receipts", icon: ReceiptIndianRupee, perm: "billing:read" },
      { href: "/expenses", label: "Expenses & P&L", icon: Wallet, perm: "expenses:read" },
    ],
  },
  {
    label: "Business Admin",
    items: [
      { href: "/employees", label: "Employees & Roles", icon: UserCog, perm: "employees:read" },
      { href: "/branches", label: "Branches", icon: Building2, perm: "branches:read" },
      { href: "/reports", label: "Reports & Exports", icon: BarChart3, perm: "reports:read" },
      { href: "/settings", label: "Business Settings", icon: Settings, perm: "settings:read" },
    ],
  },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { theme, toggleTheme } = useTheme();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [session, setSession] = useState<SessionContext | null>(null);
  const [branches, setBranches] = useState<BranchItem[]>([]);
  const [selectedBranchId, setSelectedBranchId] = useState<string>("");
  const [loading, setLoading] = useState(true);
  const [quickSearch, setQuickSearch] = useState("");

  const refreshSession = useCallback(async () => {
    try {
      const res = await fetch("/api/session");
      if (res.status === 401) {
        router.push("/login");
        return;
      }
      if (res.ok) {
        const data = await res.json();
        setSession(data.context);
        setBranches(data.branches || []);
        setSelectedBranchId((prev) => prev || data.context?.branchId || "");
      }
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    refreshSession();
  }, [refreshSession]);

  const handleLogout = async () => {
    if (isSupabaseConfigured()) {
      const supabase = createClient();
      await supabase.auth.signOut();
    }
    router.push("/login");
  };

  const handleQuickSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickSearch.trim()) return;
    router.push(`/vehicles?q=${encodeURIComponent(quickSearch.trim())}`);
    setQuickSearch("");
  };

  const canAccess = (perm: string) => {
    if (!session) return true;
    return hasPermission(session.roleCode, perm, session.customPermissions);
  };

  return (
    <WorkspaceContext.Provider
      value={{
        session,
        branches,
        selectedBranchId,
        setSelectedBranchId,
        refreshSession,
        loading,
      }}
    >
      <div className="flex min-h-screen bg-background text-foreground">
        {/* Desktop Sidebar */}
        <aside
          className={cn(
            "no-print hidden lg:flex flex-col border-r border-border/70 bg-[#0D0F12] text-slate-200 transition-all duration-200 shrink-0",
            collapsed ? "w-[74px]" : "w-[252px]"
          )}
        >
          <div className="flex h-16 items-center justify-between border-b border-white/10 px-4">
            <Link href="/dashboard" className="overflow-hidden flex items-center gap-2">
              {session?.business.logo_url ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={session.business.logo_url}
                  alt={session.business.business_name}
                  className="h-8 w-8 rounded object-cover border border-white/10"
                />
              ) : (
                <TorqueGridLogo collapsed={collapsed} />
              )}
              {!collapsed && session?.business.logo_url && (
                <span className="font-bold text-sm truncate text-white">
                  {session.business.business_name}
                </span>
              )}
            </Link>
            <button
              onClick={() => setCollapsed(!collapsed)}
              className="rounded-md p-1.5 text-slate-400 hover:bg-white/10 hover:text-white transition-colors"
              title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            >
              {collapsed ? <PanelLeftOpen className="h-4 w-4" /> : <PanelLeftClose className="h-4 w-4" />}
            </button>
          </div>

          <div className="flex-1 overflow-y-auto py-3 px-2.5 space-y-5">
            {NAV_GROUPS.map((group) => {
              const visibleItems = group.items.filter((item) => canAccess(item.perm));
              if (visibleItems.length === 0) return null;
              return (
                <div key={group.label}>
                  {!collapsed && (
                    <p className="px-2.5 pb-1.5 text-[10px] font-semibold uppercase tracking-widest text-slate-500">
                      {group.label}
                    </p>
                  )}
                  <div className="space-y-0.5">
                    {visibleItems.map((item) => {
                      const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
                      const Icon = item.icon;
                      return (
                        <Link
                          key={item.href}
                          href={item.href}
                          className={cn(
                            "group flex items-center gap-3 rounded-lg px-2.5 py-2 text-sm font-medium transition-all",
                            active
                              ? "bg-primary/15 text-white border-l-2 border-primary"
                              : "text-slate-400 hover:bg-white/5 hover:text-white"
                          )}
                          title={collapsed ? item.label : undefined}
                        >
                          <Icon
                            className={cn(
                              "h-4 w-4 shrink-0 transition-colors",
                              active ? "text-primary" : "text-slate-400 group-hover:text-white"
                            )}
                          />
                          {!collapsed && <span className="truncate">{item.label}</span>}
                        </Link>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>

          <div className="border-t border-white/10 p-3">
            {!collapsed && session && (
              <div className="mb-2.5 rounded-lg bg-white/5 p-2.5 border border-white/5">
                <p className="text-xs font-semibold text-white truncate">
                  {session.business.business_name}
                </p>
                <p className="text-[11px] text-slate-400 truncate mt-0.5 capitalize">
                  {session.fullName} • {session.roleCode.replace(/_/g, " ")}
                </p>
              </div>
            )}
            <button
              onClick={handleLogout}
              className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs font-medium text-slate-400 hover:bg-red-500/10 hover:text-red-400 transition-colors"
            >
              <LogOut className="h-4 w-4 shrink-0" />
              {!collapsed && <span>Sign Out</span>}
            </button>
          </div>
        </aside>

        {/* Mobile Drawer */}
        {mobileOpen && (
          <div className="fixed inset-0 z-50 lg:hidden flex">
            <div className="fixed inset-0 bg-black/60" onClick={() => setMobileOpen(false)} />
            <div className="relative z-10 w-64 bg-[#0D0F12] text-slate-200 flex flex-col h-full p-4 overflow-y-auto">
              <div className="flex items-center justify-between pb-4 border-b border-white/10">
                <TorqueGridLogo />
                <button onClick={() => setMobileOpen(false)} className="text-slate-400">
                  <X className="h-5 w-5" />
                </button>
              </div>
              <div className="py-4 space-y-4 flex-1">
                {NAV_GROUPS.map((group) => {
                  const visibleItems = group.items.filter((item) => canAccess(item.perm));
                  if (visibleItems.length === 0) return null;
                  return (
                    <div key={group.label}>
                      <p className="px-2 pb-1 text-[10px] font-semibold uppercase tracking-widest text-slate-500">
                        {group.label}
                      </p>
                      {visibleItems.map((item) => {
                        const Icon = item.icon;
                        const active = pathname === item.href;
                        return (
                          <Link
                            key={item.href}
                            href={item.href}
                            onClick={() => setMobileOpen(false)}
                            className={cn(
                              "flex items-center gap-3 rounded-lg px-2.5 py-2 text-sm",
                              active ? "bg-primary/15 text-white" : "text-slate-400"
                            )}
                          >
                            <Icon className="h-4 w-4" />
                            <span>{item.label}</span>
                          </Link>
                        );
                      })}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* Main Content Column */}
        <div className="flex flex-1 flex-col min-w-0">
          <header className="no-print sticky top-0 z-30 flex h-16 items-center justify-between gap-3 border-b bg-background/90 backdrop-blur px-4 lg:px-6">
            <div className="flex items-center gap-3 flex-1 min-w-0">
              <button
                onClick={() => setMobileOpen(true)}
                className="lg:hidden rounded-md p-2 border hover:bg-accent"
                aria-label="Open menu"
              >
                <Menu className="h-4 w-4" />
              </button>

              <form onSubmit={handleQuickSearch} className="relative max-w-sm flex-1 hidden sm:block">
                <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                <Input
                  value={quickSearch}
                  onChange={(e) => setQuickSearch(e.target.value)}
                  placeholder="Search vehicle reg (MH12AB1234) or mobile..."
                  className="pl-8 h-9 bg-muted/40"
                />
              </form>
            </div>

            <div className="flex items-center gap-2.5">
              {branches.length > 0 && (
                <Select value={selectedBranchId} onValueChange={setSelectedBranchId}>
                  <SelectTrigger className="w-[180px] h-9 text-xs">
                    <Building2 className="h-3.5 w-3.5 mr-1.5 text-primary shrink-0" />
                    <SelectValue placeholder="Select Branch" />
                  </SelectTrigger>
                  <SelectContent>
                    {branches.length > 1 && <SelectItem value="all">All Branches</SelectItem>}
                    {branches.map((b) => (
                      <SelectItem key={b.id} value={b.id}>
                        {b.name} ({b.code})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}

              <Button
                variant="outline"
                size="icon"
                onClick={toggleTheme}
                title={`Switch to ${theme === "dark" ? "light" : "dark"} mode`}
              >
                {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
              </Button>

              {canAccess("job_cards:create") && (
                <Link href="/job-cards?new=1">
                  <Button size="sm" className="hidden md:inline-flex font-semibold">
                    + New Job Card
                  </Button>
                </Link>
              )}
            </div>
          </header>

          <main className="flex-1 p-4 lg:p-6 max-w-[1600px] w-full mx-auto">{children}</main>
        </div>
      </div>
    </WorkspaceContext.Provider>
  );
}
