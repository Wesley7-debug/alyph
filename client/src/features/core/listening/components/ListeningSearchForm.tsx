import { Search } from "lucide-react";

interface ListeningSearchFormProps {
  searchInput: string;
  onSearchInputChange: (value: string) => void;
  onSearch: () => void;
}

export function ListeningSearchForm({
  searchInput,
  onSearchInputChange,
  onSearch,
}: ListeningSearchFormProps) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div className="flex items-center gap-2 text-xs font-semibold text-ink-950/60">
        <Search className="h-3.5 w-3.5" />
        Mention stream
      </div>

      <form
        className="flex items-center gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          onSearch();
        }}
      >
        <input
          type="search"
          value={searchInput}
          onChange={(event) => onSearchInputChange(event.target.value)}
          placeholder="Search mentions"
          className="h-9 w-48 rounded-lg border border-cream-300 bg-white px-2.5 text-xs text-ink-950 outline-none transition placeholder:text-ink-950/30 focus:border-brand-500 focus:ring-2 focus:ring-brand-500/15"
        />
      </form>
    </div>
  );
}
