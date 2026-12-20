import SignInForm from "@/components/SignInForm";
import { signOut, useAccount } from "@/data/account";

export default function Accounts() {
  const account = useAccount();
  return (
    <main id="main" className="glass panel panel--center" tabIndex={-1}>
      <section className="glass glass--inset form-card">
        <h1 className="card__title">{account ? "Your Account" : "Sign In"}</h1>
        {account ? (
          <>
            <p>
              Signed in as <strong>{account.name}</strong> ({account.email}).
            </p>
            <div className="form__row">
              <a className="btn btn--primary" href="#/packages">
                View Packages
              </a>
              <button className="btn" type="button" onClick={signOut}>
                Sign Out
              </button>
            </div>
          </>
        ) : (
          <SignInForm />
        )}
      </section>
    </main>
  );
}
