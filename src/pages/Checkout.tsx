import { useId, useState, type FormEvent } from "react";
import Icon from "@/components/Icon";
import SignInForm from "@/components/SignInForm";
import { signOut, useAccount } from "@/data/account";
import { PACKAGES, type PackageId } from "@/data/packages";
import {
  ACCEPTED,
  brandOf,
  cvcLengthOf,
  digits,
  formatExpiry,
  formatNumber,
  validate,
  type CardErrors,
} from "@/lib/payment/card";

/**
 * Checkout for one package. Signed-out visitors sign in first.
 * DEMO: no payment provider is connected, so the card is checked in the
 * browser and then thrown away; nothing is stored or sent. When payments go
 * live, the card fields become the provider's secure fields (e.g. Stripe
 * Elements), so card numbers never pass through our own code.
 */
export default function Checkout({ packageId }: { packageId: PackageId }) {
  const pkg = PACKAGES.find((p) => p.id === packageId) ?? PACKAGES[0];
  const account = useAccount();
  const [paid, setPaid] = useState(false);

  return (
    <main id="main" className="glass panel" tabIndex={-1}>
      <div className="card__header">
        <h1 className="card__title">Checkout</h1>
        <a className="btn" href="#/packages">
          Back to Packages
        </a>
      </div>
      <div className="checkout">
        <section className="glass glass--inset checkout__summary" aria-label="Order summary">
          <h2 className="card__title">{pkg.text.title}</h2>
          <p className="checkout__price">
            <strong>{pkg.price}</strong> {pkg.per}
          </p>
          <p className="hint">Monthly subscription. Cancel any time.</p>
          <ul className="checkout__features">
            {pkg.features.map((f) => (
              <li key={f.label} className={f.included ? undefined : "is-excluded"}>
                <span className={`mark ${f.included ? "mark--yes" : "mark--no"}`} aria-hidden="true">
                  <Icon name={f.included ? "check" : "close"} size={14} />
                </span>
                {f.label}
                <span className="sr-only">{f.included ? " (included)" : " (not included)"}</span>
              </li>
            ))}
          </ul>
        </section>

        <section className="glass glass--inset checkout__pay" aria-label="Payment">
          {!account ? (
            <>
              <h2 className="card__title">
                <Icon name="lock" size={18} /> Sign in to continue
              </h2>
              <p className="hint">You need to be signed in to your account to buy a package.</p>
              <SignInForm submitLabel="Sign In and Continue" />
            </>
          ) : paid ? (
            <div className="checkout__done" role="status">
              <span className="mark mark--yes mark--big" aria-hidden="true">
                <Icon name="check" size={28} />
              </span>
              <h2 className="card__title">You're on {pkg.text.title}</h2>
              <p className="hint">Demo checkout: no payment was taken and no card details were kept.</p>
              <a className="btn btn--primary" href="#/packages">
                Back to Packages
              </a>
            </div>
          ) : (
            <>
              <p className="checkout__account">
                Signed in as <strong>{account.email}</strong>.{" "}
                <button type="button" className="link-btn" onClick={signOut}>
                  Not you?
                </button>
              </p>
              <CardForm amount={pkg.price} onPaid={() => setPaid(true)} />
            </>
          )}
        </section>
      </div>
    </main>
  );
}

function CardForm({ amount, onPaid }: { amount: string; onPaid: () => void }) {
  const id = useId();
  const [card, setCard] = useState({ name: "", number: "", expiry: "", cvc: "" });
  const [errors, setErrors] = useState<CardErrors>({});
  const brand = brandOf(card.number);
  const set = (k: keyof typeof card, v: string) => {
    setCard((c) => ({ ...c, [k]: v }));
    setErrors((e) => ({ ...e, [k]: undefined })); // the message goes once the field is edited
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const found = validate(card);
    setErrors(found);
    const first = (["name", "number", "expiry", "cvc"] as const).find((k) => found[k]);
    if (first) return document.getElementById(`${id}-${first}`)?.focus();
    setCard({ name: "", number: "", expiry: "", cvc: "" }); // drop the card details straight away
    onPaid();
  };

  const field = (k: keyof CardErrors) => ({
    id: `${id}-${k}`,
    "aria-invalid": errors[k] ? true : undefined,
    "aria-describedby": errors[k] ? `${id}-${k}-err` : undefined,
  });
  const error = (k: keyof CardErrors) =>
    errors[k] && (
      <p id={`${id}-${k}-err`} className="field__error">
        {errors[k]}
      </p>
    );

  return (
    <form className="form" onSubmit={submit} noValidate>
      <div className="brands" aria-label="Accepted cards">
        <span className="hint">We accept</span>
        {ACCEPTED.map((b) => (
          <span key={b} className={`brand${brand === b ? " brand--on" : ""}`}>
            {b === "Amex" ? "American Express" : b}
          </span>
        ))}
      </div>
      <div className="field">
        <label htmlFor={`${id}-name`}>Name on Card</label>
        <input
          {...field("name")}
          className="input"
          name="cc-name"
          autoComplete="cc-name"
          spellCheck={false}
          value={card.name}
          onChange={(e) => set("name", e.target.value)}
        />
        {error("name")}
      </div>
      <div className="field">
        <label htmlFor={`${id}-number`}>Card Number</label>
        <div className="input-icon">
          <Icon name="card" size={18} />
          <input
            {...field("number")}
            className="input mono"
            name="cc-number"
            autoComplete="cc-number"
            inputMode="numeric"
            spellCheck={false}
            placeholder="1234 1234 1234 1234…"
            value={card.number}
            onChange={(e) => set("number", formatNumber(e.target.value))}
          />
          {brand && <span className="input-icon__brand">{brand}</span>}
        </div>
        {error("number")}
      </div>
      <div className="form__row">
        <div className="field">
          <label htmlFor={`${id}-expiry`}>Expiry (MM / YY)</label>
          <input
            {...field("expiry")}
            className="input mono"
            name="cc-exp"
            autoComplete="cc-exp"
            inputMode="numeric"
            placeholder="MM / YY…"
            value={card.expiry}
            onChange={(e) => set("expiry", formatExpiry(e.target.value))}
          />
          {error("expiry")}
        </div>
        <div className="field">
          <label htmlFor={`${id}-cvc`}>Security Code</label>
          <input
            {...field("cvc")}
            className="input mono"
            name="cc-csc"
            autoComplete="cc-csc"
            inputMode="numeric"
            placeholder={brand === "Amex" ? "4 digits…" : "3 digits…"}
            value={card.cvc}
            onChange={(e) => set("cvc", digits(e.target.value).slice(0, cvcLengthOf(brand)))}
          />
          {error("cvc")}
        </div>
      </div>
      <button className="btn btn--primary btn--wide" type="submit">
        <Icon name="lock" size={16} />
        Pay {amount}
      </button>
      <p className="hint">Demo checkout: no payment provider is connected yet, so nothing is charged.</p>
    </form>
  );
}
