import { useState } from "react";
import type { FormEvent } from "react";
import {
  AlertCircle,
  Building2,
  Eye,
  EyeOff,
  Lock,
  Mail,
  User,
} from "lucide-react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { AuthLayout } from "../components/auth/AuthLayout";
import { Button } from "../components/ui/Button";
import { Input } from "../components/ui/Input";
import { FullPageLoader } from "../components/ui/Spinner";
import { useAuth } from "../context/AuthContext";
import { ApiError } from "../lib/api";

export function RegisterPage() {
  const { user, loading, register } = useAuth();
  const navigate = useNavigate();

  const [name, setName] = useState("");
  const [businessName, setBusinessName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  if (loading) {
    return <FullPageLoader label="Checking your session..." />;
  }

  if (user) {
    return <Navigate to="/dashboard" replace />;
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      await register({ name, businessName, email, password });
      navigate("/dashboard", { replace: true });
    } catch (requestError) {
      setError(
        requestError instanceof ApiError
          ? requestError.message
          : "Unable to create your account right now. Please try again.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthLayout
      title="Start running on WhatsApp"
      subtitle="Create your workspace. Your first business is on us."
      footer={
        <>
          Already have an account?{" "}
          <Link
            className="font-medium text-brand-700 hover:text-brand-800"
            to="/login"
          >
            Sign in
          </Link>
        </>
      }
    >
      <form className="space-y-4" onSubmit={handleSubmit}>
        {error && (
          <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2.5 text-sm text-red-700">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <Input
          label="Your name"
          autoComplete="name"
          placeholder="Amina Yusuf"
          value={name}
          onChange={(event) => setName(event.target.value)}
          icon={<User className="h-4 w-4" />}
          required
        />

        <Input
          label="Business name"
          autoComplete="organization"
          placeholder="Acme Coffee Roasters"
          value={businessName}
          onChange={(event) => setBusinessName(event.target.value)}
          icon={<Building2 className="h-4 w-4" />}
          required
        />

        <Input
          label="Work email"
          type="email"
          autoComplete="email"
          placeholder="you@business.com"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          icon={<Mail className="h-4 w-4" />}
          required
        />

        <Input
          label="Password"
          type={showPassword ? "text" : "password"}
          autoComplete="new-password"
          placeholder="At least 8 characters"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          icon={<Lock className="h-4 w-4" />}
          hint="Use at least 8 characters."
          rightElement={
            <button
              type="button"
              onClick={() => setShowPassword((value) => !value)}
              className="grid h-8 w-8 place-items-center rounded-lg text-slate-400 transition hover:bg-slate-100 hover:text-slate-600"
              aria-label={showPassword ? "Hide password" : "Show password"}
            >
              {showPassword ? (
                <EyeOff className="h-4 w-4" />
              ) : (
                <Eye className="h-4 w-4" />
              )}
            </button>
          }
          required
        />

        <Button type="submit" className="w-full" loading={submitting}>
          Create workspace
        </Button>

        <p className="text-center text-xs leading-relaxed text-slate-400">
          By continuing you agree to use Alyph responsibly and to comply with
          WhatsApp's business messaging policies.
        </p>
      </form>
    </AuthLayout>
  );
}
