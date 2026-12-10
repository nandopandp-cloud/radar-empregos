import { Suspense } from "react";
import { AppSidebar } from "@/components/app/app-sidebar";
import { UserMenu } from "@/components/app/user-menu";
import { Separator } from "@/components/ui/separator";
import {
  SidebarInset,
  SidebarMenuSkeleton,
  SidebarProvider,
  SidebarTrigger,
} from "@/components/ui/sidebar";
import { requireUser } from "@/lib/session";

async function SidebarUser() {
  const user = await requireUser();
  return <UserMenu name={user.name} email={user.email} />;
}

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <SidebarProvider>
      <AppSidebar
        userSlot={
          <Suspense fallback={<SidebarMenuSkeleton showIcon />}>
            <SidebarUser />
          </Suspense>
        }
      />
      <SidebarInset className="min-w-0">
        <header className="sticky top-0 z-10 flex h-12 items-center gap-2 border-b bg-background/85 px-4 backdrop-blur md:hidden">
          <SidebarTrigger />
          <Separator orientation="vertical" className="h-4" />
          <span className="text-sm font-medium">LinkedIn Optimizer</span>
        </header>
        <div className="hidden md:block">
          <SidebarTrigger className="absolute left-3 top-3 z-10 text-muted-foreground" />
        </div>
        {children}
      </SidebarInset>
    </SidebarProvider>
  );
}
