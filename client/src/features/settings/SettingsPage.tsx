import { useSearchParams } from "react-router-dom";
import { SettingsContent } from "./components/SettingsContent";
import {
  SettingsNav,
  isSettingsSection,
  type SettingsSection,
} from "./components/SettingsNav";

export function SettingsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const sectionParam = searchParams.get("section");
  const activeSection: SettingsSection = isSettingsSection(sectionParam)
    ? sectionParam
    : "preferences";

  function selectSection(section: SettingsSection) {
    const next = new URLSearchParams(searchParams);

    if (section === "preferences") {
      next.delete("section");
    } else {
      next.set("section", section);
    }

    setSearchParams(next, { replace: true });
  }

  return (
    <div className="animate-fade-up space-y-6">
      <header>
        <p className="text-xs font-medium text-ink-950/45">Account</p>
        <h1 className="mt-1 font-display text-3xl font-bold tracking-[-0.04em]">
          Settings
        </h1>
        <p className="mt-2 max-w-xl text-sm leading-relaxed text-ink-950/55">
          Manage your profile, brands and the defaults used across your
          workspace.
        </p>
      </header>

      <div className="grid items-start gap-5 lg:grid-cols-[240px_minmax(0,1fr)]">
        <SettingsNav activeSection={activeSection} onSelect={selectSection} />
        <SettingsContent activeSection={activeSection} />
      </div>
    </div>
  );
}
