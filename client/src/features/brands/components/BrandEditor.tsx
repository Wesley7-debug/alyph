import { useState } from "react";
import type { Brand, BrandUpdateInput } from "@alyph/shared";
import { Trash2 } from "lucide-react";
import { Button } from "../../../components/ui/Button";
import { cn, formatDate } from "../../../lib/utils";
import { brandsCardClass } from "../brands-ui";
import { AutonomyBadge } from "./AutonomyBadge";
import { BrandForm } from "./BrandForm";
import { BrandMemoryForm } from "./BrandMemoryForm";

type BrandTab = "profile" | "memory";

const tabs: Array<{ id: BrandTab; label: string }> = [
  { id: "profile", label: "Profile" },
  { id: "memory", label: "AI memory" },
];

export function BrandEditor({
  brand,
  saving,
  saveError,
  onSave,
  deleting,
  deleteError,
  onDelete,
}: {
  brand: Brand;
  saving: boolean;
  saveError: string | null;
  onSave: (input: BrandUpdateInput) => void;
  deleting: boolean;
  deleteError: string | null;
  onDelete: () => void;
}) {
  const [tab, setTab] = useState<BrandTab>("profile");
  const [confirmingDelete, setConfirmingDelete] = useState(false);

  const meta = [brand.industry, `Created ${formatDate(brand.createdAt)}`]
    .filter(Boolean)
    .join(" · ");

  return (
    <section className={brandsCardClass}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="truncate font-display text-2xl font-bold tracking-[-0.03em]">
              {brand.name}
            </h2>
            <AutonomyBadge mode={brand.autonomyMode} />
          </div>
          <p className="mt-1 text-xs text-ink-950/45">{meta}</p>
        </div>

        {!confirmingDelete ? (
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setConfirmingDelete(true)}
            className="text-ink-950/55"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Delete
          </Button>
        ) : null}
      </div>

      {confirmingDelete ? (
        <div className="mt-4 rounded-xl border border-red-200 bg-red-50 p-3.5">
          <p className="text-sm font-semibold text-red-800">
            Delete {brand.name}?
          </p>
          <p className="mt-1 text-xs leading-relaxed text-red-700/80">
            This removes the brand, its voice and its AI memory. Content you
            already published stays on the platforms.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setConfirmingDelete(false)}
              disabled={deleting}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="danger"
              size="sm"
              loading={deleting}
              onClick={onDelete}
            >
              <Trash2 className="h-3.5 w-3.5" />
              Delete brand
            </Button>
          </div>
          {deleteError ? (
            <p className="mt-2 text-xs text-red-700" role="alert">
              {deleteError}
            </p>
          ) : null}
        </div>
      ) : null}

      <div
        role="tablist"
        aria-label="Brand sections"
        className="mt-5 flex gap-1 rounded-xl bg-cream-100 p-1"
      >
        {tabs.map(({ id, label }) => {
          const selected = tab === id;

          return (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={selected}
              onClick={() => setTab(id)}
              className={cn(
                "flex-1 rounded-lg px-3 py-2 text-xs font-semibold transition",
                selected
                  ? "bg-white text-ink-950 shadow-sm"
                  : "text-ink-950/50 hover:text-ink-950",
              )}
            >
              {label}
            </button>
          );
        })}
      </div>

      <div className="mt-5">
        {tab === "profile" ? (
          <BrandForm
            key={brand.id}
            brand={brand}
            submitLabel="Save brand"
            submitting={saving}
            error={saveError}
            onSubmit={onSave}
          />
        ) : (
          <BrandMemoryForm
            key={brand.updatedAt}
            memory={brand}
            saving={saving}
            error={saveError}
            onSave={onSave}
          />
        )}
      </div>
    </section>
  );
}
