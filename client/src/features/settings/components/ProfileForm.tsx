import { useEffect, useRef, useState } from "react";
import type { ChangeEvent, FormEvent } from "react";
import type {
  AccountProfileUpdateInput,
  AuthUser,
} from "@alyph/shared";
import { Save, Trash2, Upload } from "lucide-react";
import { Button } from "../../../components/ui/Button";
import { initials } from "../../../lib/utils";
import {
  settingsCardClass,
  settingsHelperClass,
  settingsInputClass,
  settingsLabelClass,
} from "../settings-ui";

const MAX_AVATAR_BYTES = 5 * 1024 * 1024;
const AVATAR_TYPES = ["image/jpeg", "image/png", "image/webp"];

export function ProfileForm({
  profile,
  saving,
  error,
  avatarSaving,
  avatarError,
  onSave,
  onUploadAvatar,
  onRemoveAvatar,
}: {
  profile: AuthUser;
  saving: boolean;
  error: string | null;
  avatarSaving: boolean;
  avatarError: string | null;
  onSave: (input: AccountProfileUpdateInput) => void;
  onUploadAvatar: (file: File) => void;
  onRemoveAvatar: () => void;
}) {
  const [name, setName] = useState(profile.name);
  const [imageFailed, setImageFailed] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setName(profile.name);
  }, [profile.name]);

  useEffect(() => {
    setImageFailed(false);
  }, [profile.avatarUrl]);

  const preview = profile.avatarUrl;
  const message = localError ?? avatarError ?? error;

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const trimmedName = name.trim();

    if (!trimmedName) {
      setLocalError("Enter a display name.");
      return;
    }

    setLocalError(null);
    onSave({ name: trimmedName });
  }

  function handleAvatarChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";

    if (!file) return;

    if (!AVATAR_TYPES.includes(file.type)) {
      setLocalError("Choose a JPEG, PNG or WebP image.");
      return;
    }

    if (file.size > MAX_AVATAR_BYTES) {
      setLocalError("Avatar images must be 5 MB or smaller.");
      return;
    }

    setLocalError(null);
    onUploadAvatar(file);
  }

  return (
    <section className={settingsCardClass}>
      <div>
        <h2 className="font-display text-xl font-bold tracking-[-0.03em]">
          Profile
        </h2>
        <p className="mt-1 text-sm leading-relaxed text-ink-950/50">
          How you appear inside Alyph. Your email is managed by Neon Auth.
        </p>
      </div>

      <form className="mt-6" onSubmit={handleSubmit}>
        <div className="grid gap-5 sm:grid-cols-[auto_minmax(0,1fr)]">
          <div>
            <span className="mb-1.5 block text-xs font-semibold text-ink-950/60">
              Avatar
            </span>
            {preview && !imageFailed ? (
              <img
                src={preview}
                alt=""
                onError={() => setImageFailed(true)}
                className="h-20 w-20 rounded-2xl border border-cream-300 object-cover"
              />
            ) : (
              <span className="grid h-20 w-20 place-items-center rounded-2xl bg-brand-100 font-display text-xl font-bold text-brand-700">
                {initials(profile.name)}
              </span>
            )}

            <input
              ref={fileInputRef}
              type="file"
              accept={AVATAR_TYPES.join(",")}
              onChange={handleAvatarChange}
              className="sr-only"
              aria-label="Upload avatar image"
            />

            <div className="mt-2 flex flex-wrap gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                loading={avatarSaving}
                onClick={() => fileInputRef.current?.click()}
              >
                <Upload className="h-4 w-4" />
                Upload
              </Button>
              {preview ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={avatarSaving}
                  onClick={onRemoveAvatar}
                >
                  <Trash2 className="h-4 w-4" />
                  Remove
                </Button>
              ) : null}
            </div>
            <p className={settingsHelperClass}>
              JPEG, PNG or WebP. Up to 5 MB.
            </p>
          </div>

          <div className="space-y-4">
            <div>
              <label htmlFor="settings-name" className={settingsLabelClass}>
                Display name
              </label>
              <input
                id="settings-name"
                type="text"
                value={name}
                onChange={(event) => {
                  setName(event.target.value);
                  setLocalError(null);
                }}
                maxLength={80}
                required
                autoComplete="name"
                className={settingsInputClass}
              />
            </div>

            <div>
              <label htmlFor="settings-email" className={settingsLabelClass}>
                Email
              </label>
              <input
                id="settings-email"
                type="email"
                value={profile.email}
                disabled
                className={settingsInputClass}
              />
              <p className={settingsHelperClass}>
                Sign-in email from Neon Auth. Contact support to change it.
              </p>
            </div>
          </div>
        </div>

        <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-cream-200 pt-5">
          <p className="text-xs leading-relaxed text-red-600">
            {message ?? ""}
          </p>
          <Button
            type="submit"
            loading={saving}
            className="h-10 rounded-xl bg-brand-600 px-4 text-sm font-semibold text-white hover:bg-brand-700"
          >
            <Save className="h-4 w-4" />
            Save profile
          </Button>
        </div>
      </form>
    </section>
  );
}
