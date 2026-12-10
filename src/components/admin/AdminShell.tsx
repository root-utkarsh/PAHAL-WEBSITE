"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  LayoutDashboard,
  Calendar,
  Users,
  Award,
  MessageSquare,
  Settings,
  LogOut,
  Menu,
  X,
  GraduationCap,
  ScrollText,
  BarChart3,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";

const navItems = [
  { name: "Dashboard", href: "/admin", icon: LayoutDashboard },
  { name: "Students & Portal", href: "/admin/students", icon: GraduationCap },
  { name: "Analytics", href: "/admin/analytics", icon: BarChart3 },
  { name: "Events", href: "/admin/events", icon: Calendar },
  { name: "Team", href: "/admin/team", icon: Users },
  { name: "Achievements", href: "/admin/achievements", icon: Award },
  { name: "Submissions", href: "/admin/submissions", icon: MessageSquare },
  { name: "Audit Log", href: "/admin/audit-log", icon: ScrollText },
  { name: "Settings", href: "/admin/settings", icon: Settings },
];

export function AdminShell({
  adminEmail,
  children,
}: {
  adminEmail?: string | null;
  children: React.ReactNode;
}) {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const pathname = usePathname();
  const router = useRouter();

  const handleLogout = async () => {
    const supabase = createClient();
    await supabase.auth.signOut();
    router.push("/login");
    router.refresh();
  };

  return (
    <div className="min-h-screen bg-[#FFF0F5] flex flex-col md:flex-row">
      {/* Mobile Header */}
      <header className="md:hidden flex items-center justify-between bg-[#880E4F] text-white p-4">
        <span className="font-heading text-xl font-bold">PAHAL Admin</span>
        <button
          type="button"
          onClick={() => setSidebarOpen(!sidebarOpen)}
          className="text-white p-1"
          aria-label={sidebarOpen ? "Close admin menu" : "Open admin menu"}
          aria-expanded={sidebarOpen}
          aria-controls="admin-sidebar"
        >
          {sidebarOpen ? (
            <X size={24} aria-hidden="true" />
          ) : (
            <Menu size={24} aria-hidden="true" />
          )}
        </button>
      </header>

      {/* Sidebar */}
      <aside
        id="admin-sidebar"
        aria-label="Admin sidebar"
        className={cn(
          "fixed inset-y-0 left-0 z-50 w-64 bg-[#880E4F] text-white transform transition-transform duration-200 ease-in-out md:relative md:translate-x-0",
          sidebarOpen ? "translate-x-0" : "-translate-x-full"
        )}
      >
        <div className="flex flex-col h-full">
          <div className="p-6 hidden md:block">
            <h1 className="font-heading text-2xl font-bold">PAHAL Admin</h1>
            {adminEmail && (
              <p className="text-xs text-white/65 truncate mt-1">{adminEmail}</p>
            )}
          </div>

          <nav aria-label="Admin navigation" className="flex-1 px-4 py-4 space-y-2">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = pathname === item.href;

              return (
                <Link
                  key={item.name}
                  href={item.href}
                  aria-current={isActive ? "page" : undefined}
                  onClick={() => setSidebarOpen(false)}
                  className={cn(
                    "flex items-center space-x-3 px-4 py-3 rounded-xl transition-colors",
                    isActive
                      ? "bg-[#FF8DA1] text-[#880E4F] font-semibold"
                      : "hover:bg-white/10 hover:text-white text-white/80"
                  )}
                >
                  <Icon size={20} aria-hidden="true" />
                  <span>{item.name}</span>
                </Link>
              );
            })}
          </nav>

          <div className="p-4 border-t border-white/10 space-y-2">
            <Link
              href="/dashboard"
              onClick={() => setSidebarOpen(false)}
              className="flex items-center justify-center w-full px-4 py-2 text-xs text-white/80 hover:text-white hover:bg-white/10 rounded-xl transition-colors"
            >
              Student Portal View
            </Link>
            <Button
              onClick={handleLogout}
              variant="ghost"
              className="w-full flex items-center justify-start space-x-3 px-4 py-3 text-white/80 hover:text-white hover:bg-white/10 rounded-xl"
            >
              <LogOut size={20} aria-hidden="true" />
              <span>Logout</span>
            </Button>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-h-screen overflow-hidden">
        <main
          id="main-content"
          tabIndex={-1}
          className="flex-1 overflow-y-auto p-4 md:p-8"
        >
          {children}
        </main>
      </div>

      {/* Mobile overlay */}
      {sidebarOpen && (
        <div
          aria-hidden="true"
          className="fixed inset-0 bg-black/50 z-40 md:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}
    </div>
  );
}
