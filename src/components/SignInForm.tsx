import { useId, useState, type FormEvent } from "react";
import { signIn } from "@/data/account";

/** Demo sign-in form (see src/data/account.ts): no account server yet. */
export default function SignInForm({ submitLabel = "Sign In" }: { submitLabel?: string }) {
  const id = useId();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errors, setErrors] = useState<{ email?: string; password?: string }>({});

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const next: typeof errors = {};
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) next.email = "Enter a valid email, e.g. name@example.com.";
    if (password.length < 8) next.password = "Passwords have at least 8 characters.";
    setErrors(next);
    if (next.email) return document.getElementById(`${id}-email`)?.focus();
    if (next.password) return document.getElementById(`${id}-password`)?.focus();
    const local = email.trim().split("@")[0];
    signIn({ email: email.trim(), name: local.charAt(0).toUpperCase() + local.slice(1) });
  };

  return (
    <form className="form" onSubmit={submit} noValidate>
      <div className="field">
        <label htmlFor={`${id}-email`}>Email</label>
        <input
          id={`${id}-email`}
          className="input"
          type="email"
          name="email"
          autoComplete="email"
          spellCheck={false}
          placeholder="name@example.com…"
          value={email}
          aria-invalid={errors.email ? true : undefined}
          aria-describedby={errors.email ? `${id}-email-err` : undefined}
          onChange={(e) => setEmail(e.target.value)}
        />
        {errors.email && (
          <p id={`${id}-email-err`} className="field__error">
            {errors.email}
          </p>
        )}
      </div>
      <div className="field">
        <label htmlFor={`${id}-password`}>Password</label>
        <input
          id={`${id}-password`}
          className="input"
          type="password"
          name="password"
          autoComplete="current-password"
          value={password}
          aria-invalid={errors.password ? true : undefined}
          aria-describedby={errors.password ? `${id}-password-err` : undefined}
          onChange={(e) => setPassword(e.target.value)}
        />
        {errors.password && (
          <p id={`${id}-password-err`} className="field__error">
            {errors.password}
          </p>
        )}
      </div>
      <button className="btn btn--primary" type="submit">
        {submitLabel}
      </button>
      <p className="hint">Demo sign-in: accounts aren't checked yet, and your password is never stored.</p>
    </form>
  );
}
