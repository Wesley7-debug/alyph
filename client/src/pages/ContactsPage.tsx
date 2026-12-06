import { useDeferredValue, useState } from "react";
import type { FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type {
  Contact,
  ConversationSummary,
  CreateContactInput,
} from "@alyph/shared";
import {
  MessageSquare,
  Plus,
  Search,
  Trash2,
  UserPlus,
} from "lucide-react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { PageHeader } from "../components/layout/PageHeader";
import { Avatar } from "../components/ui/Avatar";
import { Button } from "../components/ui/Button";
import { EmptyState } from "../components/ui/EmptyState";
import { Input } from "../components/ui/Input";
import { Modal } from "../components/ui/Modal";
import { Textarea } from "../components/ui/Textarea";
import { useAuth } from "../context/AuthContext";
import { api, ApiError } from "../lib/api";
import { formatDate, formatPhone } from "../lib/utils";

const emptyForm = {
  name: "",
  waId: "",
  email: "",
  company: "",
  notes: "",
};

export function ContactsPage() {
  const { activeBusiness } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [search, setSearch] = useState("");
  const deferredSearch = useDeferredValue(search);
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const [formError, setFormError] = useState<string | null>(null);

  const contactsQuery = useQuery({
    queryKey: ["contacts", activeBusiness?.id, deferredSearch.trim()],
    queryFn: () => {
      const params = new URLSearchParams();
      if (deferredSearch.trim()) params.set("search", deferredSearch.trim());
      return api.get<{ contacts: Contact[] }>(
        `/contacts${params.size > 0 ? `?${params.toString()}` : ""}`,
      );
    },
    enabled: Boolean(activeBusiness),
  });

  const contacts = contactsQuery.data?.contacts ?? [];

  const createContact = useMutation({
    mutationFn: (input: CreateContactInput) =>
      api.post<{ contact: Contact }>("/contacts", input),
    onSuccess: () => {
      toast.success("Contact added");
      setModalOpen(false);
      setForm(emptyForm);
      setFormError(null);
      void queryClient.invalidateQueries({ queryKey: ["contacts"] });
      void queryClient.invalidateQueries({ queryKey: ["dashboard"] });
    },
    onError: (error) => {
      setFormError(
        error instanceof ApiError ? error.message : "Could not add contact",
      );
    },
  });

  const deleteContact = useMutation({
    mutationFn: (contactId: string) =>
      api.delete(`/contacts/${contactId}`),
    onSuccess: () => {
      toast.success("Contact removed");
      void queryClient.invalidateQueries({ queryKey: ["contacts"] });
      void queryClient.invalidateQueries({ queryKey: ["conversations"] });
      void queryClient.invalidateQueries({ queryKey: ["dashboard"] });
    },
    onError: (error) => {
      toast.error(
        error instanceof ApiError ? error.message : "Could not remove contact",
      );
    },
  });

  const startConversation = useMutation({
    mutationFn: (contactId: string) =>
      api.post<{ conversation: ConversationSummary }>("/conversations", {
        contactId,
      }),
    onSuccess: (data) => {
      navigate(`/inbox?c=${data.conversation.id}`);
    },
    onError: (error) => {
      toast.error(
        error instanceof ApiError
          ? error.message
          : "Could not open that conversation",
      );
    },
  });

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);

    createContact.mutate({
      name: form.name,
      waId: form.waId,
      email: form.email || undefined,
      company: form.company || undefined,
      notes: form.notes || undefined,
    });
  }

  function handleDelete(contact: Contact) {
    const confirmed = window.confirm(
      `Delete ${contact.name}? Their conversation history will also be removed.`,
    );

    if (confirmed) {
      deleteContact.mutate(contact.id);
    }
  }

  return (
    <div>
      <PageHeader
        title="Contacts"
        description="The people and businesses you talk to on WhatsApp."
        actions={
          <Button onClick={() => setModalOpen(true)}>
            <Plus className="h-4 w-4" />
            Add contact
          </Button>
        }
      />

      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="w-full sm:max-w-xs">
          <Input
            placeholder="Search by name, number or company"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            icon={<Search className="h-4 w-4" />}
            aria-label="Search contacts"
          />
        </div>
        <p className="text-xs text-slate-500">
          {contacts.length} contact{contacts.length === 1 ? "" : "s"}
        </p>
      </div>

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-5 py-3 font-medium">Contact</th>
                <th className="px-5 py-3 font-medium">Phone</th>
                <th className="px-5 py-3 font-medium">Company</th>
                <th className="px-5 py-3 font-medium">Added</th>
                <th className="px-5 py-3 text-right font-medium">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {contactsQuery.isLoading ? (
                Array.from({ length: 5 }).map((_, index) => (
                  <tr key={index}>
                    <td className="px-5 py-4" colSpan={5}>
                      <div className="h-8 animate-pulse rounded bg-slate-100" />
                    </td>
                  </tr>
                ))
              ) : contacts.length === 0 ? (
                <tr>
                  <td colSpan={5}>
                    <EmptyState
                      icon={UserPlus}
                      title={
                        search ? "No matching contacts" : "No contacts yet"
                      }
                      description={
                        search
                          ? "Try a different name, number or company."
                          : "Add your first customer to start a WhatsApp conversation."
                      }
                      action={
                        !search ? (
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => setModalOpen(true)}
                          >
                            <Plus className="h-4 w-4" />
                            Add contact
                          </Button>
                        ) : undefined
                      }
                    />
                  </td>
                </tr>
              ) : (
                contacts.map((contact) => (
                  <tr
                    key={contact.id}
                    className="transition hover:bg-slate-50/70"
                  >
                    <td className="px-5 py-4">
                      <div className="flex items-center gap-3">
                        <Avatar name={contact.name} />
                        <div className="min-w-0">
                          <p className="truncate font-medium text-slate-900">
                            {contact.name}
                          </p>
                          {contact.email && (
                            <p className="truncate text-xs text-slate-500">
                              {contact.email}
                            </p>
                          )}
                        </div>
                      </div>
                    </td>
                    <td className="px-5 py-4 text-slate-600">
                      {formatPhone(contact.waId)}
                    </td>
                    <td className="px-5 py-4 text-slate-600">
                      {contact.company ?? "—"}
                    </td>
                    <td className="px-5 py-4 text-slate-500">
                      {formatDate(contact.createdAt)}
                    </td>
                    <td className="px-5 py-4">
                      <div className="flex items-center justify-end gap-1">
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() =>
                            startConversation.mutate(contact.id)
                          }
                          disabled={startConversation.isPending}
                          aria-label={`Message ${contact.name}`}
                          title="Message"
                        >
                          <MessageSquare className="h-4 w-4" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="text-slate-400 hover:text-red-600"
                          onClick={() => handleDelete(contact)}
                          disabled={deleteContact.isPending}
                          aria-label={`Delete ${contact.name}`}
                          title="Delete"
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <Modal
        open={modalOpen}
        onClose={() => {
          setModalOpen(false);
          setFormError(null);
        }}
        title="Add a contact"
        description="Save a customer's WhatsApp number and context."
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
              form="contact-form"
              loading={createContact.isPending}
            >
              Add contact
            </Button>
          </>
        }
      >
        <form
          id="contact-form"
          className="space-y-4"
          onSubmit={handleSubmit}
        >
          {formError && (
            <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2.5 text-sm text-red-700">
              {formError}
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              label="Name"
              value={form.name}
              onChange={(event) =>
                setForm((current) => ({
                  ...current,
                  name: event.target.value,
                }))
              }
              placeholder="Grace Mwangi"
              required
            />
            <Input
              label="WhatsApp number"
              value={form.waId}
              onChange={(event) =>
                setForm((current) => ({
                  ...current,
                  waId: event.target.value,
                }))
              }
              placeholder="254712345678"
              hint="Include the country code."
              required
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              label="Email (optional)"
              type="email"
              value={form.email}
              onChange={(event) =>
                setForm((current) => ({
                  ...current,
                  email: event.target.value,
                }))
              }
              placeholder="grace@bakery.com"
            />
            <Input
              label="Company (optional)"
              value={form.company}
              onChange={(event) =>
                setForm((current) => ({
                  ...current,
                  company: event.target.value,
                }))
              }
              placeholder="Mwangis Bakery"
            />
          </div>

          <Textarea
            label="Notes (optional)"
            rows={3}
            value={form.notes}
            onChange={(event) =>
              setForm((current) => ({
                ...current,
                notes: event.target.value,
              }))
            }
            placeholder="Delivery preferences, order history, anything useful."
          />
        </form>
      </Modal>
    </div>
  );
}
