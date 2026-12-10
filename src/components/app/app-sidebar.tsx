"use client";

import {
  GaugeIcon,
  LanguagesIcon,
  LayoutDashboardIcon,
  SearchIcon,
  Settings2Icon,
  SparklesIcon,
  UserRoundIcon,
  UserRoundPenIcon,
} from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";
import { usePathname } from "next/navigation";
import { Logo } from "@/components/app/logo";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
  useSidebar,
} from "@/components/ui/sidebar";

const NAV = [
  {
    label: "Principal",
    items: [
      { href: "/app", label: "Visão geral", icon: LayoutDashboardIcon, exact: true },
      { href: "/app/perfil", label: "Meu perfil profissional", icon: UserRoundIcon },
    ],
  },
  {
    label: "Inteligência",
    items: [
      { href: "/app/diagnostico", label: "Diagnóstico do LinkedIn", icon: GaugeIcon },
      { href: "/app/mercado", label: "Pesquisa de mercado", icon: SearchIcon },
      { href: "/app/otimizacao", label: "Otimização do perfil", icon: SparklesIcon },
    ],
  },
  {
    label: "Configurações",
    items: [
      { href: "/app/configuracoes/cadastro", label: "Meu cadastro", icon: UserRoundPenIcon },
      { href: "/app/configuracoes/preferencias", label: "Preferências", icon: Settings2Icon },
      { href: "/app/configuracoes/idiomas", label: "Idiomas", icon: LanguagesIcon },
    ],
  },
];

/** Pure nav: `pathname` is null in the prerendered shell (no active item yet). */
function NavMenu({ pathname, onNavigate }: { pathname: string | null; onNavigate: () => void }) {
  return NAV.map((group) => (
    <SidebarGroup key={group.label}>
      <SidebarGroupLabel>{group.label}</SidebarGroupLabel>
      <SidebarGroupContent>
        <SidebarMenu>
          {group.items.map((item) => {
            const active = pathname !== null && (item.exact ? pathname === item.href : pathname.startsWith(item.href));
            return (
              <SidebarMenuItem key={item.href}>
                <SidebarMenuButton asChild isActive={active} tooltip={item.label}>
                  <Link href={item.href} onClick={onNavigate}>
                    <item.icon />
                    <span>{item.label}</span>
                  </Link>
                </SidebarMenuButton>
              </SidebarMenuItem>
            );
          })}
        </SidebarMenu>
      </SidebarGroupContent>
    </SidebarGroup>
  ));
}

function ActiveNavMenu({ onNavigate }: { onNavigate: () => void }) {
  const pathname = usePathname();
  return <NavMenu pathname={pathname} onNavigate={onNavigate} />;
}

export function AppSidebar({ userSlot }: { userSlot: React.ReactNode }) {
  const { setOpenMobile } = useSidebar();
  const close = () => setOpenMobile(false);
  return (
    <Sidebar collapsible="icon" variant="sidebar">
      <SidebarHeader className="px-3 py-4">
        <Link href="/app" className="flex items-center" onClick={close}>
          <Logo className="group-data-[collapsible=icon]:[&>span:last-child]:hidden" />
        </Link>
      </SidebarHeader>
      <SidebarContent>
        <Suspense fallback={<NavMenu pathname={null} onNavigate={close} />}>
          <ActiveNavMenu onNavigate={close} />
        </Suspense>
      </SidebarContent>
      <SidebarFooter>{userSlot}</SidebarFooter>
      <SidebarRail />
    </Sidebar>
  );
}
