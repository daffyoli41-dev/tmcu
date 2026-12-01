"use client";
import { useEffect, useRef, useState } from "react";
import {
  browserLocalPersistence,
  browserSessionPersistence,
  getIdTokenResult,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut,
  setPersistence,
  sendPasswordResetEmail,
} from "firebase/auth";
import { auth } from "@/lib/firebase/client";
import { ensureUserProfile } from "@/lib/firebase/user-profile";
import { ArrowLeft, LockKeyhole, MailCheck, ShieldCheck } from "lucide-react";
import { useRouter } from "next/navigation";
const otpApi = (process.env.NEXT_PUBLIC_OTP_API_BASE_URL || "").replace(
  /\/$/,
  "",
);
const RESEND_SECONDS = 60;
export default function LoginPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [otpStep, setOtpStep] = useState(false);
  const [resendCountdown, setResendCountdown] = useState(0);
  const signInStarted = useRef(false);
  const initialAuthChecked = useRef(false);
  const router = useRouter();
  useEffect(() => {
    if (!auth) return;
    const firebaseAuth = auth;
    return onAuthStateChanged(firebaseAuth, async (existingUser) => {
      if (initialAuthChecked.current) return;
      initialAuthChecked.current = true;
      if (!existingUser || signInStarted.current) return;
      try {
        const token = await getIdTokenResult(existingUser, true);
        if (token.claims.otpVerified === true) {
          router.replace("/banking/dashboard");
          return;
        }
        await signOut(firebaseAuth);
      } catch (authError) {
        setError(
          authError instanceof Error
            ? authError.message
            : "Could not restore your sign-in session.",
        );
      }
    });
  }, [router]);
  useEffect(() => {
    if (resendCountdown <= 0) return;
    const timer = setTimeout(
      () => setResendCountdown((value) => Math.max(0, value - 1)),
      1000,
    );
    return () => clearTimeout(timer);
  }, [resendCountdown]);
  const countdownLabel = `${String(Math.floor(resendCountdown / 60)).padStart(2, "0")}:${String(resendCountdown % 60).padStart(2, "0")}`;
  async function requestOtp(idToken: string) {
    const res = await fetch(`${otpApi}/auth/send-otp`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${idToken}`,
        "Content-Type": "application/json",
      },
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok)
      throw new Error(data.error || "Could not send verification code.");
  }
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setNotice("");
    if (!auth) {
      setError("Firebase is not configured. Check your .env.local settings.");
      return;
    }
    if (!otpApi) {
      setError(
        "Email OTP is not connected yet. Deploy the OTP service and add its URL as NEXT_PUBLIC_OTP_API_BASE_URL.",
      );
      return;
    }
    setBusy(true);
    signInStarted.current = true;
    try {
      await setPersistence(auth, browserSessionPersistence);
      const credential = await signInWithEmailAndPassword(
        auth,
        email,
        password,
      );
      await requestOtp(await credential.user.getIdToken());
      setOtpStep(true);
      setResendCountdown(RESEND_SECONDS);
      setNotice(`A verification code was sent to ${credential.user.email}.`);
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : "Unable to sign in or send verification code.";
      try {
        if (auth?.currentUser) await signOut(auth);
        setError(message);
      } catch (signOutError) {
        setError(
          `${message} ${
            signOutError instanceof Error
              ? `Unable to clear the incomplete session: ${signOutError.message}`
              : "Unable to clear the incomplete session."
          }`,
        );
      }
    } finally {
      setBusy(false);
    }
  }
  async function verify(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setNotice("");
    if (!auth?.currentUser) {
      setError("Your sign-in session expired. Please sign in again.");
      setOtpStep(false);
      return;
    }
    const user = auth.currentUser;
    setBusy(true);
    try {
      const token = await auth.currentUser.getIdToken();
      const res = await fetch(`${otpApi}/auth/verify-otp`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ code }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Verification failed.");
      await user.getIdToken(true);
      await setPersistence(auth, browserLocalPersistence);
      await ensureUserProfile(user);
      router.replace("/banking/dashboard");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to verify code.");
    } finally {
      setBusy(false);
    }
  }
  async function resend() {
    setError("");
    setNotice("");
    if (!auth?.currentUser) {
      setError("Sign in again to request a code.");
      setOtpStep(false);
      return;
    }
    setBusy(true);
    try {
      await requestOtp(await auth.currentUser.getIdToken());
      setResendCountdown(RESEND_SECONDS);
      setNotice("A new code has been sent.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not resend code.");
    } finally {
      setBusy(false);
    }
  }
  async function reset() {
    setError("");
    setNotice("");
    if (!auth || !email) {
      setError("Enter your email first, then choose Forgot password.");
      return;
    }
    try {
      await sendPasswordResetEmail(auth, email);
      setNotice("Password reset email sent if this address is registered.");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not send reset email.",
      );
    }
  }
  return (
    <main className="login-shell">
      <a className="login-brand" href="/">
        <span className="brand-mark">TM</span> TRUST MARK <small>CREDIT UNION</small>
      </a>
      <div className={`login-box ${otpStep ? "login-box-otp" : ""}`}>
        <a href="/" className="back-link">
          <ArrowLeft size={16} /> Back to home
        </a>
        <p className="eyebrow">SECURE ONLINE BANKING</p>
        {!otpStep ? (
          <>
            <h1>Welcome back</h1>
            <p className="login-sub">Sign in to your Trust Mark Credit Union account.</p>
            <form onSubmit={submit}>
              <label>
                Email address
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  autoComplete="email"
                />
              </label>
              <label>
                Password
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter password"
                  autoComplete="off"
                />
              </label>
              <button type="button" className="forgot" onClick={reset}>
                Forgot password?
              </button>
              <button disabled={busy} className="button-primary login-submit">
                {busy ? "Signing in…" : "Continue securely"}
              </button>
            </form>
          </>
        ) : (
          <div className="otp-step">
            <div className="otp-heading-icon">
              <MailCheck size={28} />
            </div>
            <h1>Check your email</h1>
            <p className="login-sub">
              Enter the six-digit verification code we sent to <b>{email}</b>.
              The code expires in five minutes.
            </p>
            <form onSubmit={verify}>
              <label>
                Verification code
                <input
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  pattern="[0-9]{6}"
                  maxLength={6}
                  required
                  value={code}
                  onChange={(e) =>
                    setCode(e.target.value.replace(/\D/g, "").slice(0, 6))
                  }
                  placeholder="000000"
                  className="otp-input"
                />
              </label>
              <button
                disabled={busy || code.length !== 6}
                className="button-primary login-submit"
              >
                {busy ? "Verifying…" : "Verify & sign in"}
              </button>
            </form>
            <div className="otp-actions">
              <button
                type="button"
                className="forgot"
                onClick={resend}
                disabled={busy || resendCountdown > 0}
              >
                {resendCountdown > 0
                  ? `Resend code in ${countdownLabel}`
                  : "Resend code"}
              </button>
              <button
                type="button"
                className="forgot"
                onClick={() => {
                  setOtpStep(false);
                  setCode("");
                  setError("");
                }}
              >
                Use another sign-in
              </button>
            </div>
          </div>
        )}
        {(error || notice) && (
          <div className={error ? "status-alert login-feedback" : "status-alert otp-notice login-feedback"}>
            {error ? <LockKeyhole size={18} /> : <ShieldCheck size={18} />}
            <span>{error || notice}</span>
          </div>
        )}
      </div>
      <footer className="login-footer">Secure sign-in with a one-time code</footer>
    </main>
  );
}
