import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import type { AutonomyMode, Brand, BrandInput } from "@alyph/shared";
import { Check, Save, Sparkles, X } from "lucide-react";
import { useAuthStore } from "../../../store/authStore";
import { Button } from "../../../components/ui/Button";
import { cn } from "../../../lib/utils";
import {
  autonomyOptions,
  brandsHelperClass,
  brandsInputClass,
  brandsLabelClass,
  brandsTextareaClass,
} from "../brands-ui";
import { brandsApi } from "../brands-api";

interface BrandFormValues {
  name: string;
  description: string;
  industry: string;
  audience: string;
  voice: string;
  personality: string;
  offeringsText: string;
  objectivesText: string;
  summary: string;
  pillarsText: string;
  valuesText: string;
  listeningKeywordsText: string;
  autonomyMode: AutonomyMode;
}

function initialValues(brand?: Brand): BrandFormValues {
  return {
    name: brand?.name ?? "",
    description: brand?.description ?? "",
    industry: brand?.industry ?? "",
    audience: brand?.audience ?? "",
    voice: brand?.voice ?? "",
    personality: brand?.personality ?? "",
    offeringsText: (brand?.offerings ?? []).join("\n"),
    objectivesText: (brand?.objectives ?? []).join("\n"),
    summary: brand?.summary ?? "",
    pillarsText: (brand?.pillars ?? []).join("\n"),
    valuesText: (brand?.values ?? []).join("\n"),
    listeningKeywordsText: (brand?.listeningKeywords ?? []).join("\n"),
    autonomyMode: brand?.autonomyMode ?? "approve",
  };
}

function linesToList(value: string): string[] {
  return [
    ...new Set(
      value
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter(Boolean),
    ),
  ].slice(0, 12);
}

export function BrandForm({
  brand,
  submitLabel,
  submitting,
  error,
  onSubmit,
  onCancel,
}: {
  brand?: Brand;
  submitLabel: string;
  submitting: boolean;
  error: string | null;
  onSubmit: (input: BrandInput) => void;
  onCancel?: () => void;
}) {
  const userId = useAuthStore((state) => state.user?.id ?? null);
  const draftKey =
    !brand && userId ? `alyph:brand-profile-draft:${userId}` : null;
  const [values, setValues] = useState<BrandFormValues>(() => {
    if (draftKey) {
      try {
        const stored = window.localStorage.getItem(draftKey);
        if (stored) {
          const parsed: unknown = JSON.parse(stored);
          if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
            return { ...initialValues(), ...(parsed as Partial<BrandFormValues>) };
          }
        }
      } catch {
        // A blocked or malformed local draft should not block the form.
      }
    }

    return initialValues(brand);
  });
  const [localError, setLocalError] = useState<string | null>(null);
  const [brief, setBrief] = useState("");
  const [generating, setGenerating] = useState(false);
  const [generated, setGenerated] = useState(() => {
    if (!draftKey) return false;

    try {
      return Boolean(window.localStorage.getItem(draftKey));
    } catch {
      return false;
    }
  });
  const canGenerate = !brand;

  useEffect(() => {
    if (!draftKey || !generated) return;

    try {
      window.localStorage.setItem(draftKey, JSON.stringify(values));
    } catch {
      // The form still works if storage is unavailable.
    }
  }, [draftKey, generated, values]);

  useEffect(() => {
    if (!brand || !userId) return;

    try {
      window.localStorage.removeItem(`alyph:brand-profile-draft:${userId}`);
    } catch {
      // Ignore storage failures when cleaning up after a saved brand.
    }
  }, [brand, userId]);

  function update<K extends keyof BrandFormValues>(
    key: K,
    value: BrandFormValues[K],
  ) {
    setValues((current) => ({ ...current, [key]: value }));
    setLocalError(null);
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const name = values.name.trim();

    if (!name) {
      setLocalError("Give your brand a name.");
      return;
    }

    if (name.length > 80) {
      setLocalError("Brand names can be at most 80 characters.");
      return;
    }

    setLocalError(null);
    onSubmit({
      name,
      description: values.description.trim(),
      industry: values.industry.trim() || null,
      audience: values.audience.trim() || null,
      voice: values.voice.trim() || null,
      personality: values.personality.trim() || null,
      offerings: linesToList(values.offeringsText),
      objectives: linesToList(values.objectivesText),
      summary: values.summary.trim(),
      pillars: linesToList(values.pillarsText),
      values: linesToList(values.valuesText),
      listeningKeywords: linesToList(values.listeningKeywordsText),
      autonomyMode: values.autonomyMode,
    });
  }

  async function generateProfile() {
    setLocalError(null);
    setGenerating(true);

    try {
      const profile = await brandsApi.generate({ brief });
      setValues((current) => ({
        ...current,
        name: profile.name,
        description: profile.description ?? "",
        industry: profile.industry ?? "",
        audience: profile.audience ?? "",
        voice: profile.voice ?? "",
        personality: profile.personality ?? "",
        offeringsText: (profile.offerings ?? []).join("\n"),
        objectivesText: (profile.objectives ?? []).join("\n"),
        summary: profile.summary ?? "",
        pillarsText: (profile.pillars ?? []).join("\n"),
        valuesText: (profile.values ?? []).join("\n"),
        listeningKeywordsText: (profile.listeningKeywords ?? []).join("\n"),
      }));
      setGenerated(true);
    } catch (error) {
      setLocalError(
        error instanceof Error ? error.message : "Alyph couldn't generate a brand profile.",
      );
    } finally {
      setGenerating(false);
    }
  }

  const message = localError ?? error;

  return (
    <form className="space-y-5" onSubmit={handleSubmit}>
      {canGenerate ? (
        generated ? (
          <section className="rounded-xl border border-sage-200 bg-sage-50/70 p-3.5">
            <p className="flex items-center gap-1.5 text-xs font-semibold text-sage-700">
              <Check className="h-3.5 w-3.5" />
              Full profile generated
            </p>
            <p className="mt-1 text-[11px] leading-relaxed text-sage-700/75">
              Every field below has been filled from your brief. Review and
              edit anything before creating your brand. AI generation only runs
              once per account.
            </p>
          </section>
        ) : (
          <section className="rounded-xl border border-brand-200 bg-brand-50/50 p-3.5">
            <label htmlFor="brand-ai-brief" className={brandsLabelClass}>
              Describe the business in your own words
            </label>
            <textarea
              id="brand-ai-brief"
              value={brief}
              onChange={(event) => setBrief(event.target.value)}
              placeholder="A small Lagos bakery making celebration cakes and pastries for busy families..."
              rows={3}
              maxLength={2000}
              className={brandsTextareaClass}
              disabled={submitting || generating}
            />
            <p className={brandsHelperClass}>
              Alyph will fill every field below from this brief. It runs once per
              account; review and edit the result before saving.
            </p>
            <Button
              type="button"
              size="sm"
              onClick={() => void generateProfile()}
              loading={generating}
              disabled={submitting || generating || brief.trim().length < 10}
              className="mt-3 bg-brand-600 text-white hover:bg-brand-700"
            >
              {!generating ? <Sparkles className="h-4 w-4" /> : null}
              Generate full profile
            </Button>
          </section>
        )
      ) : null}

      <div>
        <label htmlFor="brand-name" className={brandsLabelClass}>
          Brand name <span className="text-red-500">*</span>
        </label>
        <input
          id="brand-name"
          type="text"
          value={values.name}
          onChange={(event) => update("name", event.target.value)}
          placeholder="e.g. Northwind Studio"
          maxLength={80}
          autoComplete="off"
          className={brandsInputClass}
          disabled={submitting}
          required
        />
        <p className={brandsHelperClass}>
          The name Alyph uses when planning and writing for this brand.
        </p>
      </div>

      <div>
        <label htmlFor="brand-industry" className={brandsLabelClass}>
          Industry
        </label>
        <input
          id="brand-industry"
          type="text"
          value={values.industry}
          onChange={(event) => update("industry", event.target.value)}
          placeholder="e.g. B2B software"
          maxLength={80}
          autoComplete="off"
          className={brandsInputClass}
          disabled={submitting}
        />
      </div>

      <div>
        <span className={brandsLabelClass}>Autonomy mode</span>
        <div className="grid gap-2 sm:grid-cols-3">
          {autonomyOptions.map(
            ({ value, label, description, icon: Icon }) => {
              const selected = values.autonomyMode === value;

              return (
                <label
                  key={value}
                  className={cn(
                    "cursor-pointer rounded-xl border p-3 text-left transition focus-within:ring-2 focus-within:ring-brand-500/30",
                    selected
                      ? "border-brand-500 bg-brand-50/50"
                      : "border-cream-300 bg-white hover:border-cream-400",
                  )}
                >
                  <input
                    type="radio"
                    name="brand-autonomy"
                    value={value}
                    checked={selected}
                    onChange={() => update("autonomyMode", value)}
                    className="sr-only"
                    disabled={submitting}
                  />
                  <span
                    className={cn(
                      "flex items-center gap-1.5 text-xs font-semibold",
                      selected ? "text-brand-800" : "text-ink-950/65",
                    )}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    {label}
                  </span>
                  <span className="mt-1 block text-[11px] leading-relaxed text-ink-950/45">
                    {description}
                  </span>
                </label>
              );
            },
          )}
        </div>
        <p className={brandsHelperClass}>
          How much Alyph can do without your approval for this brand.
        </p>
      </div>

      <div>
        <label htmlFor="brand-description" className={brandsLabelClass}>
          What the brand does
        </label>
        <textarea
          id="brand-description"
          value={values.description}
          onChange={(event) => update("description", event.target.value)}
          placeholder="A short description of the products, offers and positioning."
          rows={3}
          maxLength={2000}
          className={brandsTextareaClass}
          disabled={submitting}
        />
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="brand-offerings" className={brandsLabelClass}>
            Products and services
          </label>
          <textarea
            id="brand-offerings"
            value={values.offeringsText}
            onChange={(event) => update("offeringsText", event.target.value)}
            placeholder={"One per line, e.g.\nBrand strategy\nSocial media management"}
            rows={4}
            className={brandsTextareaClass}
            disabled={submitting}
          />
          <p className={brandsHelperClass}>
            One product or service per line. Up to 12.
          </p>
        </div>

        <div>
          <label htmlFor="brand-objectives" className={brandsLabelClass}>
            Current objectives
          </label>
          <textarea
            id="brand-objectives"
            value={values.objectivesText}
            onChange={(event) => update("objectivesText", event.target.value)}
            placeholder={"One per line, e.g.\nBook more discovery calls\nLaunch the new offer"}
            rows={4}
            className={brandsTextareaClass}
            disabled={submitting}
          />
          <p className={brandsHelperClass}>
            What the business is trying to achieve right now. Up to 12.
          </p>
        </div>
      </div>

      <div>
        <label htmlFor="brand-summary" className={brandsLabelClass}>
          Alyph's business memory
        </label>
        <textarea
          id="brand-summary"
          value={values.summary}
          onChange={(event) => update("summary", event.target.value)}
          placeholder="Important context and guardrails for how Alyph represents the business."
          rows={3}
          maxLength={2000}
          className={brandsTextareaClass}
          disabled={submitting}
        />
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="brand-pillars" className={brandsLabelClass}>Content pillars</label>
          <textarea
            id="brand-pillars"
            value={values.pillarsText}
            onChange={(event) => update("pillarsText", event.target.value)}
            placeholder="One per line"
            rows={3}
            className={brandsTextareaClass}
            disabled={submitting}
          />
        </div>
        <div>
          <label htmlFor="brand-values" className={brandsLabelClass}>Brand values</label>
          <textarea
            id="brand-values"
            value={values.valuesText}
            onChange={(event) => update("valuesText", event.target.value)}
            placeholder="One per line"
            rows={3}
            className={brandsTextareaClass}
            disabled={submitting}
          />
        </div>
      </div>

      <div>
        <label htmlFor="brand-audience" className={brandsLabelClass}>
          Audience
        </label>
        <textarea
          id="brand-audience"
          value={values.audience}
          onChange={(event) => update("audience", event.target.value)}
          placeholder="Who the brand speaks to, what they care about and the problems they have."
          rows={3}
          maxLength={500}
          className={brandsTextareaClass}
          disabled={submitting}
        />
      </div>

      <div>
        <label htmlFor="brand-voice" className={brandsLabelClass}>
          Voice and tone
        </label>
        <textarea
          id="brand-voice"
          value={values.voice}
          onChange={(event) => update("voice", event.target.value)}
          placeholder="How the brand sounds: direct, warm, playful, technical, things to avoid."
          rows={3}
          maxLength={500}
          className={brandsTextareaClass}
          disabled={submitting}
        />
      </div>

      <div>
        <label htmlFor="brand-personality" className={brandsLabelClass}>
          Personality and interests
        </label>
        <textarea
          id="brand-personality"
          value={values.personality}
          onChange={(event) => update("personality", event.target.value)}
          placeholder="Curious, warm and a little playful. Loves weekend baking, local music and celebrating Lagos creative life. Keep it human, not salesy."
          rows={4}
          maxLength={1000}
          className={brandsTextareaClass}
          disabled={submitting}
        />
        <p className={brandsHelperClass}>
          Give Alyph a human character and the interests it can talk about beyond products. Do not add private personal details.
        </p>
      </div>

      <div>
        <label htmlFor="brand-listening-keywords" className={brandsLabelClass}>
          Listening keywords
        </label>
        <textarea
          id="brand-listening-keywords"
          value={values.listeningKeywordsText}
          onChange={(event) =>
            update("listeningKeywordsText", event.target.value)
          }
          placeholder={"One per line, e.g.\nNorthwind Studio\nbrand photography\ncreative services"}
          rows={3}
          className={brandsTextareaClass}
          disabled={submitting}
        />
        <p className={brandsHelperClass}>
          Terms Alyph monitors in social listening. One per line. Up to 12.
        </p>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-cream-200 pt-4">
        <p className="text-xs leading-relaxed text-red-600" role="alert">
          {message ?? ""}
        </p>
        <div className="flex flex-wrap gap-2">
          {onCancel ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={onCancel}
              disabled={submitting}
            >
              <X className="h-4 w-4" />
              Cancel
            </Button>
          ) : null}
          <Button
            type="submit"
            size="sm"
            loading={submitting}
            className="bg-brand-600 text-white hover:bg-brand-700"
          >
            <Save className="h-4 w-4" />
            {submitLabel}
          </Button>
        </div>
      </div>
    </form>
  );
}
