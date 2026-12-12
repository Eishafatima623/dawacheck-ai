import ProtectedView from "@/components/ProtectedView";
import CabinetWorkspace from "@/components/CabinetWorkspace";

export const metadata = {
  title: "Family Medicine Cabinet — DawaCheck",
};

export default function CabinetPage() {
  return (
    <ProtectedView
      title="Family Medicine Cabinet"
      subtitle="Organize household medicines by family member, track expiry alerts, and manage dosage notes."
      loginRedirect="/login?next=/cabinet"
    >
      <CabinetWorkspace />
    </ProtectedView>
  );
}
