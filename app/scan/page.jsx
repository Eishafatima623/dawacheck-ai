import ProtectedView from "@/components/ProtectedView";
import ScanWorkspace from "@/components/ScanWorkspace";

export const metadata = {
  title: "Clinical Medicine Safety Hub — DawaCheck",
};

export default function ScanPage() {
  return (
    <ProtectedView
      title="DawaCheck Clinical Hub"
      subtitle="Verify strips with Vision + OCR, manage dose reminders, screen drug interactions, find Pakistani generic alternatives, and check pharmacy availability."
      loginRedirect="/login?next=/scan"
    >
      {(session) => (
        <ScanWorkspace preferredLanguage={session.preferredLanguage} />
      )}
    </ProtectedView>
  );
}
