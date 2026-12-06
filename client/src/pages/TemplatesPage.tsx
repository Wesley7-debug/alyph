import { useState } from "react";
import type { FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type {
  CreateTemplateInput,
  Template,
  TemplateCategory,
} from "@alyph/shared";
import { TEMPLATE_CATEGORIES } from "@alyph/shared";
import { FileText, Info, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { PageHeader } from "../components/layout/PageHeader";
import { Button } from "../components/ui/Button";
import { Card } from "../components/ui/Card";
import { EmptyState } from "../components/ui/EmptyState";
import { Input } from "../components/ui/Input";
import { Modal } from "../components/ui/Modal";
import { StatusBadge } from "../components/ui/StatusBadge";
import { Textarea } from "../components/ui/Textarea";
import { useAuth } from "../context/AuthContext";
import { api, ApiError } from "../lib/api";
import { formatRelative } from "../lib/utils";

const emptyForm = {
  name: "",
  category: "UTILITY" as TemplateCategory,
  language: "en_US",
  body: "",
};

export function TemplatesPage() {
  const { activeBusiness } = useAuth();
  const queryClient = useQueryClient();

  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const [formError, setFormError] = useState<string | null>(null);

  const templatesQuery = useQuery({
    queryKey: ["templates", activeBusiness?.id],
    queryFn: () => api.get<{ templates: Template[] }>("/templates"),
    enabled: Boolean(activeBusiness),
  });

  const templates = templatesQuery.data?.templates ?? [];

  const createTemplate = useMutation({
    mutationFn: (input: CreateTemplateInput) =>
      api.post<{ template: Template }>("/templates", input),
    onSuccess: () => {
      toast.success("Template created");
      setModalOpen(false);
      setForm(emptyForm);
      setFormError(null);
      void queryClient.invalidateQueries({ queryKey: ["templates"] });
    },
    onError: (error) => {
      setFormError(
        error instanceof ApiError
          ? error.message
          : "Could not create template",
      );
    },
  });

  const deleteTemplate = useMutation({
    mutationFn: (templateId: string) =>
      api.delete(`/templates/${templateId}`),
    onSuccess: () => {
      toast.success("Template deleted");
      void queryClient.invalidateQueries({ queryKey: ["templates"] });
    },
    onError: (error) => {
      toast.error(
        error instanceof ApiError
          ? error.message
          : "Could not delete template",
      );
    },
  });

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);

    createTemplate.mutate({
      name: form.name,
      category: form.category,
      language: form.language,
      body: form.body,
    });
  }

  function handleDelete(template: Template) {
    if (window.confirm(`Delete the "${template.name}" template?`)) {
      deleteTemplate.mutate(template.id);
    }
  }

  return (
    <div>
      <PageHeader
        title="Templates"
        description="Reusable messages for orders, updates and campaigns."
        actions={
          <Button onClick={() => setModalOpen(true)}>
            <Plus className="h-4 w-4" />
            New template
          </Button>
        }
      />

      <div className="mb-5 flex items-start gap-2.5 rounded-xl border border-sky-100 bg-sky-50 px-4 py-3 text-sm text-sky-800">
        <Info className="mt-0.5 h-4 w-4 shrink-0" />
        <p className="leading-relaxed">
          Templates start as drafts. In production, submit them to Meta for
          approval before sending them to customers outside a 24-hour window.
        </p>
      </div>

      {templatesQuery.isLoading ? (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 3 }).map((_, index) => (
            <Card
              key={index}
              className="h-56 animate-pulse border-slate-100 bg-slate-100"
            />
          ))}
        </div>
      ) : templates.length === 0 ? (
        <Card>
          <EmptyState
            icon={FileText}
            title="No templates yet"
            description="Create a reusable message for order updates, welcome offers or re-engagement."
            action={
              <Button
                variant="outline"
                size="sm"
                onClick={() => setModalOpen(true)}
              >
                <Plus className="h-4 w-4" />
                New template
              </Button>
            }
          />
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {templates.map((template) => (
            <Card key={template.id} className="flex flex-col p-5">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="truncate font-mono text-sm font-semibold text-slate-900">
                    {template.name}
                  </p>
                  <p className="mt-1 text-xs text-slate-400">
                    {template.language}
                  </p>
                </div>
                <StatusBadge status={template.status} />
              </div>

              <div className="mt-3">
                <StatusBadge status={template.category} />
              </div>

              <p className="mt-4 line-clamp-4 flex-1 whitespace-pre-wrap text-sm leading-relaxed text-slate-600">
                {template.body}
              </p>

              <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3">
                <span className="text-xs text-slate-400">
                  Updated {formatRelative(template.updatedAt)}
                </span>
                <Button
                  variant="ghost"
                  size="icon"
                  className="text-slate-400 hover:text-red-600"
                  onClick={() => handleDelete(template)}
                  disabled={deleteTemplate.isPending}
                  aria-label={`Delete ${template.name}`}
                  title="Delete template"
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>
            </Card>
          ))}
        </div>
      )}

      <Modal
        open={modalOpen}
        onClose={() => {
          setModalOpen(false);
          setFormError(null);
        }}
        title="New template"
        description="Draft a message your team can reuse."
        footer={
          <>
            <Button
              variant="outline"
              onClick={() => {
                setModalOpen(false);
                setFormError(null);
              }}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              form="template-form"
              loading={createTemplate.isPending}
            >
              Create template
            </Button>
          </>
        }
      >
        <form
          id="template-form"
          className="space-y-4"
          onSubmit={handleSubmit}
        >
          {formError && (
            <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2.5 text-sm text-red-700">
              {formError}
            </div>
          )}

          <Input
            label="Template name"
            value={form.name}
            onChange={(event) =>
              setForm((current) => ({
                ...current,
                name: event.target.value,
              }))
            }
            placeholder="order_update"
            hint="Lowercase letters, numbers and underscores."
            required
          />

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label
                htmlFor="template-category"
                className="block text-sm font-medium text-slate-700"
              >
                Category
              </label>
              <select
                id="template-category"
                value={form.category}
                onChange={(event) =>
                  setForm((current) => ({
                    ...current,
                    category: event.target.value as TemplateCategory,
                  }))
                }
                className="h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 shadow-sm outline-none transition focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20"
              >
                {TEMPLATE_CATEGORIES.map((category) => (
                  <option key={category} value={category}>
                    {category.charAt(0) +
                      category.slice(1).toLowerCase()}
                  </option>
                ))}
              </select>
            </div>

            <Input
              label="Language"
              value={form.language}
              onChange={(event) =>
                setForm((current) => ({
                  ...current,
                  language: event.target.value,
                }))
              }
              placeholder="en_US"
              required
            />
          </div>

          <Textarea
            label="Message body"
            rows={5}
            value={form.body}
            onChange={(event) =>
              setForm((current) => ({
                ...current,
                body: event.target.value,
              }))
            }
            placeholder="Hi {{1}}, your order {{2}} is on the way."
            hint="Use {{1}}, {{2}} for variables. Meta limits bodies to 1024 characters."
            required
          />

          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
            <p className="text-xs font-medium text-slate-700">Preview</p>
            <p className="mt-1 whitespace-pre-wrap text-xs leading-relaxed text-slate-500">
              {form.body || "Your template body will appear here."}
            </p>
          </div>
        </form>
      </Modal>
    </div>
  );
}
