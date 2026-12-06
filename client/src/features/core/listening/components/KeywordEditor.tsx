import { useState } from "react";
import type {
  ListeningKeyword,
  ListeningKeywordCreateInput,
  ListeningKeywordKind,
  Platform,
} from "@alyph/shared";
import {
  LISTENING_KEYWORD_KINDS,
} from "@alyph/shared";
import { Plus, Tag } from "lucide-react";
import { Button } from "../../../../components/ui/Button";
import { KeywordList } from "./KeywordList";
import { KeywordPlatformPicker } from "./KeywordPlatformPicker";
import { keywordKindLabels } from "../listening-ui";

const MAX_KEYWORDS = 40;

export function KeywordEditor({
  keywords,
  creating,
  updatingId,
  deletingId,
  error,
  onAdd,
  onToggle,
  onDelete,
}: {
  keywords: ListeningKeyword[];
  creating: boolean;
  updatingId: string | null;
  deletingId: string | null;
  error: string | null;
  onAdd: (input: ListeningKeywordCreateInput) => void;
  onToggle: (keyword: ListeningKeyword, isActive: boolean) => void;
  onDelete: (keyword: ListeningKeyword) => void;
}) {
  const [value, setValue] = useState("");
  const [kind, setKind] = useState<ListeningKeywordKind>("brand");
  const [platforms, setPlatforms] = useState<Platform[]>([]);
  const activeCount = keywords.filter((keyword) => keyword.isActive).length;

  function togglePlatform(platform: Platform): void {
    setPlatforms((current) =>
      current.includes(platform)
        ? current.filter((item) => item !== platform)
        : [...current, platform],
    );
  }

  function add(): void {
    const trimmed = value.trim();

    if (!trimmed) return;

    onAdd({
      value: trimmed,
      kind,
      platforms,
      isActive: true,
    });
    setValue("");
  }

  return (
    <section className="rounded-2xl border border-cream-300 bg-white p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <span className="grid h-8 w-8 place-items-center rounded-lg bg-cream-100 text-ink-950/65">
              <Tag className="h-4 w-4" strokeWidth={1.8} />
            </span>
            <h2 className="text-sm font-semibold text-ink-950">
              What Alyph listens for
            </h2>
          </div>
          <p className="mt-2 max-w-xl text-xs leading-relaxed text-ink-950/50">
            Add your brand, products, services, campaigns, competitors and
            industry terms. Leave platforms unchecked to search every platform
            Alyph can access.
          </p>
        </div>
        <span className="rounded-full border border-cream-300 bg-cream-50 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.1em] text-ink-950/45">
          {activeCount}/{MAX_KEYWORDS} active
        </span>
      </div>

      <form
        className="mt-4 grid gap-2 sm:grid-cols-[minmax(0,1fr)_150px_auto]"
        onSubmit={(event) => {
          event.preventDefault();
          add();
        }}
      >
        <input
          value={value}
          onChange={(event) => setValue(event.target.value)}
          placeholder="Brand name, product, #campaign or competitor"
          maxLength={80}
          className="h-10 rounded-lg border border-cream-300 bg-white px-3 text-sm text-ink-950 outline-none transition placeholder:text-ink-950/30 focus:border-brand-500 focus:ring-2 focus:ring-brand-500/15"
          disabled={creating || activeCount >= MAX_KEYWORDS}
          aria-label="New listening keyword"
        />
        <select
          value={kind}
          onChange={(event) =>
            setKind(event.target.value as ListeningKeywordKind)
          }
          className="h-10 rounded-lg border border-cream-300 bg-white px-2.5 text-xs text-ink-950 outline-none transition focus:border-brand-500 focus:ring-2 focus:ring-brand-500/15"
          aria-label="Keyword type"
        >
          {LISTENING_KEYWORD_KINDS.map((item) => (
            <option key={item} value={item}>
              {keywordKindLabels[item]}
            </option>
          ))}
        </select>
        <Button
          type="submit"
          size="sm"
          className="h-10"
          loading={creating}
          disabled={creating || !value.trim() || activeCount >= MAX_KEYWORDS}
        >
          <Plus className="h-4 w-4" />
          Add
        </Button>
      </form>

      <KeywordPlatformPicker
        platforms={platforms}
        onToggle={togglePlatform}
      />

      <p className="mt-2 text-xs text-red-600" role="alert">
        {error ?? ""}
      </p>

      <KeywordList
        keywords={keywords}
        updatingId={updatingId}
        deletingId={deletingId}
        onToggle={onToggle}
        onDelete={onDelete}
      />
    </section>
  );
}
