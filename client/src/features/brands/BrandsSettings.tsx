import { useState } from "react";
import { AlertCircle, Loader2, Palette, Plus, RefreshCw } from "lucide-react";
import { Button } from "../../components/ui/Button";
import { cn } from "../../lib/utils";
import { BrandEditor } from "./components/BrandEditor";
import { BrandForm } from "./components/BrandForm";
import { brandsCardClass } from "./brands-ui";
import { useBrands } from "./useBrands";

function messageOf(error: unknown): string | null {
  return error instanceof Error && error.message ? error.message : null;
}

export function BrandsSettings() {
  const { query, createMutation, updateMutation, deleteMutation } = useBrands();
  const [creating, setCreating] = useState(false);

  const brand = query.data?.[0] ?? null;

  const heading = (
    <div>
      <h2 className="font-display text-xl font-bold tracking-[-0.03em]">
        Brand
      </h2>
      <p className="mt-1 max-w-lg text-sm leading-relaxed text-ink-950/50">
        The voice, audience and memory Alyph uses when planning and writing for
        your business.
      </p>
    </div>
  );

  if (query.isPending) {
    return (
      <section className={brandsCardClass}>
        {heading}
        <div className="mt-6 flex items-center gap-3 rounded-xl bg-cream-50 p-4 text-sm text-ink-950/50">
          <Loader2 className="h-4 w-4 animate-spin text-brand-600" />
          Loading brand…
        </div>
      </section>
    );
  }

  if (query.isError) {
    return (
      <section className={brandsCardClass}>
        {heading}
        <div className="mt-5 rounded-xl border border-red-100 bg-red-50/60 p-4">
          <span className="grid h-9 w-9 place-items-center rounded-lg bg-white text-red-600">
            <AlertCircle className="h-4 w-4" />
          </span>
          <p className="mt-3 text-sm font-semibold">Brand could not load</p>
          <p className="mt-1 text-xs leading-relaxed text-ink-950/55">
            {messageOf(query.error) ??
              "Check your connection and try again. Your saved brand is safe."}
          </p>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => void query.refetch()}
            className="mt-3"
          >
            <RefreshCw className="h-4 w-4" />
            Try again
          </Button>
        </div>
      </section>
    );
  }

  if (!brand) {
    if (creating) {
      return (
        <section className={brandsCardClass}>
          <h3 className="font-display text-xl font-bold tracking-[-0.03em]">
            Create your brand
          </h3>
          <p className="mt-1 text-sm leading-relaxed text-ink-950/50">
            Start with the basics. You can add AI memory right after.
          </p>
          <div className="mt-5">
            <BrandForm
              submitLabel="Create brand"
              submitting={createMutation.isPending}
              error={
                createMutation.isError ? messageOf(createMutation.error) : null
              }
              onCancel={() => setCreating(false)}
              onSubmit={(input) =>
                createMutation.mutate(input, {
                  onSuccess: () => setCreating(false),
                })
              }
            />
          </div>
        </section>
      );
    }

    return (
      <section className={cn(brandsCardClass, "text-center sm:p-10")}>
        <span className="mx-auto grid h-12 w-12 place-items-center rounded-xl bg-cream-100 text-ink-950/60">
          <Palette className="h-5 w-5" />
        </span>
        <h2 className="mt-4 font-display text-xl font-bold tracking-[-0.03em]">
          No brand yet
        </h2>
        <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-ink-950/55">
          Your brand holds the voice, audience and memory Alyph writes with.
          Add it once, then connect the accounts it should publish to.
        </p>
        <Button
          type="button"
          onClick={() => setCreating(true)}
          className="mt-6 h-10 bg-brand-600 text-white hover:bg-brand-700"
        >
          <Plus className="h-4 w-4" />
          Create your brand
        </Button>
      </section>
    );
  }

  return (
    <div className="space-y-4">
      <section className={brandsCardClass}>{heading}</section>

      <BrandEditor
        key={brand.id}
        brand={brand}
        saving={updateMutation.isPending}
        saveError={
          updateMutation.isError ? messageOf(updateMutation.error) : null
        }
        onSave={(input) => updateMutation.mutate({ brandId: brand.id, input })}
        deleting={deleteMutation.isPending}
        deleteError={
          deleteMutation.isError ? messageOf(deleteMutation.error) : null
        }
        onDelete={() => deleteMutation.mutate(brand.id)}
      />
    </div>
  );
}
