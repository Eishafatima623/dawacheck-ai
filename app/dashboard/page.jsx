import ProtectedView from "@/components/ProtectedView";
import DashboardWorkspace from "@/components/DashboardWorkspace";

export const metadata = {
  title: "Dashboard — DawaCheck",
};

export default function DashboardPage() {
  return (
    <ProtectedView
      title="Dashboard"
      subtitle="Live overview of your medicine scans and Family Health Cabinet."
      loginRedirect="/login?next=/dashboard"
    >
      {(session) => <DashboardWorkspace user={session} />}
    </ProtectedView>
  );
}
