import ProtectedView from "@/components/ProtectedView";
import SettingsWorkspace from "@/components/SettingsWorkspace";

export const metadata = {
  title: "Settings — DawaCheck",
};

export default function SettingsPage() {
  return (
    <ProtectedView
      title="Settings"
      subtitle="Manage your profile, bilingual guidance preference, and password."
      loginRedirect="/login?next=/settings"
    >
      {(session) => <SettingsWorkspace initialUser={session} />}
    </ProtectedView>
  );
}
