import { useState } from "react";
import type { FormEvent } from "react";
import type { Brand } from "@alyph/shared";
import { Plus, Save, Sparkles, X } from "lucide-react";
import { Button } from "../../../components/ui/Button";
import {
  brandsHelperClass,
  brandsInputClass,
  brandsLabelClass,
  brandsTextareaClass,
} from "../brands-ui";

const MAX_ITEMS = 12;
const MAX_ITEM_LENGTH = 80;

export function BrandMemoryForm({
  memory,
  saving,
  error,
  onSave,
}: {
  memory: Pick<Brand, "summary" | "pillars" | "values">;
  saving: boolean;
  error: string | null;
  onSave: (input: {
    summary: string;
    pillars: string[];
    values: string[];
  }) => void;
}) {
  const [summary, setSummary] = useState(memory.summary);
  const [pillars, setPillars] = useState<string[]>(memory.pillars);
  const [values, setValues] = useState<string[]>(memory.values);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    onSave({
      summary: summary.trim(),
      pillars: pillars.map((item) => item.trim()).filter(Boolean),
      values: values.map((item) => item.trim()).filter(Boolean),
    });
  }

  return (
    <form className="space-y-5" onSubmit={handleSubmit}>
      <div className="rounded-xl border border-brand-100 bg-brand-50/50 p-3.5">
        <p className="flex items-center gap-1.5 text-xs font-semibold text-brand-800">
          <Sparkles className="h-3.5 w-3.5" />
          Alyph remembers this in every prompt
        </p>
        <p className="mt-1 text-[11px] leading-relaxed text-ink-950/50">
          Keep it short and specific. Brand memory grounds strategies, posts and
          replies, and it is private to your account.
        </p>
      </div>

      <div>
        <label htmlFor="brand-memory-summary" className={brandsLabelClass}>
          Summary
        </label>
        <textarea
          id="brand-memory-summary"
          value={summary}
          onChange={(event) => setSummary(event.target.value)}
          placeholder="The one-paragraph version of this brand: what it sells, who it serves and what makes it different."
          rows={5}
          maxLength={2000}
          className={brandsTextareaClass}
          disabled={saving}
        />
        <p className={brandsHelperClass}>
          The distilled positioning Alyph should keep in mind.
        </p>
      </div>

      <TagListEditor
        id="brand-memory-pillars"
        label="Content pillars"
        helper="Recurring themes this brand should post about."
        placeholder="e.g. Behind the scenes"
        items={pillars}
        disabled={saving}
        onChange={setPillars}
      />

      <TagListEditor
        id="brand-memory-values"
        label="Brand values"
        helper="Non-negotiables: beliefs, boundaries and things to avoid."
        placeholder="e.g. No hype or fear-based marketing"
        items={values}
        disabled={saving}
        onChange={setValues}
      />

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-cream-200 pt-4">
        <p className="text-xs leading-relaxed text-red-600" role="alert">
          {error ?? ""}
        </p>
        <Button
          type="submit"
          size="sm"
          loading={saving}
          className="bg-brand-600 text-white hover:bg-brand-700"
        >
          <Save className="h-4 w-4" />
          Save memory
        </Button>
      </div>
    </form>
  );
}

function TagListEditor({
  id,
  label,
  helper,
  placeholder,
  items,
  disabled,
  onChange,
}: {
  id: string;
  label: string;
  helper: string;
  placeholder: string;
  items: string[];
  disabled: boolean;
  onChange: (items: string[]) => void;
}) {
  const atLimit = items.length >= MAX_ITEMS;

  return (
    <div>
      <div className="flex items-center justify-between gap-3">
        <span className={brandsLabelClass}>{label}</span>
        <button
          type="button"
          onClick={() => onChange([...items, ""])}
          disabled={disabled || atLimit}
          className="inline-flex items-center gap-1 text-[11px] font-semibold text-brand-700 transition hover:text-brand-800 disabled:cursor-not-allowed disabled:opacity-40"
        >
          <Plus className="h-3 w-3" />
          Add
        </button>
      </div>
      <p className={brandsHelperClass}>{helper}</p>

      {items.length === 0 ? (
        <p className="mt-2 rounded-lg bg-cream-50 px-3 py-2 text-xs text-ink-950/40">
          Nothing added yet.
        </p>
      ) : (
        <div className="mt-2 space-y-2">
          {items.map((item, index) => (
            <div key={`${id}-${index}`} className="flex gap-2">
              <input
                type="text"
                value={item}
                aria-label={`${label} item ${index + 1}`}
                onChange={(event) =>
                  onChange(
                    items.map((current, currentIndex) =>
                      currentIndex === index ? event.target.value : current,
                    ),
                  )
                }
                placeholder={placeholder}
                maxLength={MAX_ITEM_LENGTH}
                disabled={disabled}
                className={brandsInputClass}
              />
              <button
                type="button"
                aria-label={`Remove ${label.toLowerCase()} item`}
                onClick={() =>
                  onChange(items.filter((_, currentIndex) => currentIndex !== index))
                }
                disabled={disabled}
                className="grid h-11 w-11 shrink-0 place-items-center rounded-lg border border-cream-300 text-ink-950/40 transition hover:bg-cream-50 hover:text-red-600 disabled:cursor-not-allowed disabled:opacity-40"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          ))}
        </div>
      )}

      {atLimit ? (
        <p className="mt-1 text-[11px] text-ink-950/40">
          You can add up to {MAX_ITEMS} items.
        </p>
      ) : null}
    </div>
  );
}
