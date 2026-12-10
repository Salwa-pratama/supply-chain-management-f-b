import AppSidebar from "@/components/layout/AppSidebar";

export default function KasirSidebar() {
  return (
    <AppSidebar
      role="kasir"
      userProfile={{
        name: "Kasir Outlet",
        title: "Kasir & POS Operator",
        initials: "KO",
        location: "Kopi Kenangan Senopati #04",
      }}
    />
  );
}
