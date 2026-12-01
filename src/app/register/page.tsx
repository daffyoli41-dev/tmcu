"use client";
import { useState } from "react";
import {
  createUserWithEmailAndPassword,
  updateProfile,
} from "firebase/auth";
import {
  doc,
  serverTimestamp,
  writeBatch,
} from "firebase/firestore";
import { auth, db } from "@/lib/firebase/client";
import { createDefaultUserProfile } from "@/lib/firebase/user-profile";
import { createRandomId } from "@/lib/random-id";
import { useRouter } from "next/navigation";
export default function RegisterPage() {
  const [name, setName] = useState(""),
    [email, setEmail] = useState(""),
    [password, setPassword] = useState(""),
    [message, setMessage] = useState(""),
    [busy, setBusy] = useState(false);
  const router = useRouter();
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!auth || !db) {
      setMessage(
        "Configure Firebase in .env.local to enable account registration.",
      );
      return;
    }
    setBusy(true);
    try {
      const cred = await createUserWithEmailAndPassword(auth, email, password);
      await updateProfile(cred.user, { displayName: name.trim() });
      const checkingAccount = doc(db, "accounts", createRandomId());
      const savingsAccount = doc(db, "accounts", createRandomId());
      const card = doc(db, "cards", createRandomId());
      const cardIssuedAction = doc(db, "cardActions", createRandomId());
      const checkingOpening = doc(db, "transactions", createRandomId());
      const savingsOpening = doc(db, "transactions", createRandomId());
      const batch = writeBatch(db);

      const userProfile = createDefaultUserProfile(
        cred.user,
        [checkingAccount.id, savingsAccount.id],
        [card.id],
      );
      batch.set(doc(db, "users", cred.user.uid), userProfile);

      for (const [account, opening, accountType, name] of [
        [checkingAccount, checkingOpening, "checking", "Trust Mark Checking"],
        [savingsAccount, savingsOpening, "savings", "Trust Mark Savings"],
      ] as const) {
        batch.set(account, {
          ownerId: cred.user.uid,
          name,
          accountType,
          accountNumber: account.id,
          balance: 0,
          currency: "USD",
          status: "Active",
          createdAt: serverTimestamp(),
        });
        batch.set(opening, {
          ownerId: cred.user.uid,
          accountId: account.id,
          type: "account_opened",
          description: "Account opened",
          amount: 0,
          currency: "USD",
          reference: opening.id,
          status: "Completed",
          createdAt: serverTimestamp(),
        });
      }

      batch.set(card, {
        ownerId: cred.user.uid,
        accountId: checkingAccount.id,
        cardholderName: userProfile.fullName,
        cardType: "debit",
        last4: card.id.slice(-4).toUpperCase(),
        status: "Active",
        createdAt: serverTimestamp(),
      });
      batch.set(cardIssuedAction, {
        ownerId: cred.user.uid,
        cardId: card.id,
        action: "issued",
        createdAt: serverTimestamp(),
      });

      await batch.commit();
      router.push("/login");
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Registration failed.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="login-shell">
      <a className="login-brand" href="/">
        <span className="brand-mark">TM</span> TRUST MARK <small>CREDIT UNION</small>
      </a>
      <div className="login-box">
        <a className="back-link" href="/">
          ← Back to home
        </a>
        <p className="eyebrow">ACCOUNT ENROLLMENT</p>
        <h1>Create an account</h1>
        <p className="login-sub">
          Create your online banking sign-in. This does not open a real bank account.
        </p>
        <form onSubmit={submit}>
          <label>
            Full name
            <input
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Your name"
            />
          </label>
          <label>
            Email address
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
            />
          </label>
          <label>
            Password (at least 6 characters)
            <input
              type="password"
              minLength={6}
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="new-password"
            />
          </label>
          <button className="button-primary login-submit" disabled={busy}>
            {busy ? "Creating…" : "Create account"}
          </button>
        </form>
        {message && <div className="status-alert">{message}</div>}
        <div className="login-enroll">
          Already enrolled? <a href="/login">Sign in</a>
        </div>
      </div>
      <footer className="login-footer">Secure online banking</footer>
    </main>
  );
}
