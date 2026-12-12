import ProtectedView from "@/components/ProtectedView";
import ScanWorkspace from "@/components/ScanWorkspace";

export const metadata = {
  title: "Scan Medicine Strip — DawaCheck",
};

export default function ScanPage() {
  return (
    <ProtectedView
      title="Scan Medicine Strip"
      subtitle="Upload or photograph a blister strip to extract active ingredients, expiry date, packaging cues, and bilingual English/Urdu guidance."
      loginRedirect="/login?next=/scan"
    >
      {(session) => (
        <ScanWorkspace preferredLanguage={session.preferredLanguage} />
      )}
    </ProtectedView>
  );
}
