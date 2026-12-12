import ProtectedView from "@/components/ProtectedView";
import HistoryWorkspace from "@/components/HistoryWorkspace";

export const metadata = {
  title: "Scan History — DawaCheck",
};

export default function HistoryPage() {
  return (
    <ProtectedView
      title="Scan History"
      subtitle="Search, filter, and review all verified medicine strips in your account."
      loginRedirect="/login?next=/history"
    >
      {(session) => (
        <HistoryWorkspace preferredLanguage={session.preferredLanguage} />
      )}
    </ProtectedView>
  );
}
