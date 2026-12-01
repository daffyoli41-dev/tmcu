"use client";

import { useEffect, useState, type FormEvent } from "react";
import { onAuthStateChanged } from "firebase/auth";
import {
  collection,
  onSnapshot,
  query,
  type Timestamp,
  where,
} from "firebase/firestore";
import {
  ArrowLeftRight,
  CheckCircle2,
  Loader2,
  ShieldCheck,
} from "lucide-react";
import PortalShell from "@/components/banking/portal-shell";
import { formatMoney, formatTransactionDateTime, useBankingData } from "@/lib/firebase/banking-data";
import { auth, db } from "@/lib/firebase/client";

const otpApi = (process.env.NEXT_PUBLIC_OTP_API_BASE_URL || "").replace(
  /\/$/,
  "",
);

type TransferHistoryRecord = {
  id: string;
  accountId: string;
  recipientName: string;
  recipientAccountNumber: string;
  recipientRoutingNumber?: string;
  recipientBank: string;
  narration?: string;
  amount: number;
  currency: string;
  status: string;
  createdAt?: Timestamp;
};

type CompletedTransfer = {
  transferId: string;
  amount: number;
  currency: string;
  newBalance: number;
};

function parseAmountToCents(value: string) {
  const trimmed = value.trim();
  if (!/^\d{1,10}(?:\.\d{1,2})?$/.test(trimmed)) return null;
  const amount = Number(trimmed);
  if (!Number.isFinite(amount) || amount <= 0 || amount > 1_000_000_000) {
    return null;
  }
  const cents = Math.round(amount * 100);
  return Number.isSafeInteger(cents) ? cents : null;
}

function isValidRoutingNumber(value: string) {
  if (!/^\d{9}$/.test(value)) return false;
  const digits = [...value].map(Number);
  const checksum =
    3 * (digits[0] + digits[3] + digits[6]) +
    7 * (digits[1] + digits[4] + digits[7]) +
    digits[2] + digits[5] + digits[8];
  return checksum % 10 === 0;
}

function readableError(error: unknown, fallback: string) {
  return error instanceof Error ? error.message : fallback;
}

export default function TransfersPage() {
  const {
    accounts,
    loading: accountsLoading,
    error: accountsError,
  } = useBankingData();
  const [history, setHistory] = useState<TransferHistoryRecord[]>([]);
  const [historyLoading, setHistoryLoading] = useState(true);
  const [historyError, setHistoryError] = useState("");
  const [review, setReview] = useState(false);
  const [otpStep, setOtpStep] = useState(false);
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);
  const [amount, setAmount] = useState("");
  const [recipientName, setRecipientName] = useState("");
  const [recipientAccountNumber, setRecipientAccountNumber] = useState("");
  const [recipientRoutingNumber, setRecipientRoutingNumber] = useState("");
  const [recipientBank, setRecipientBank] = useState("");
  const [narration, setNarration] = useState("");
  const [accountId, setAccountId] = useState("");
  const [challengeId, setChallengeId] = useState("");
  const [otpCode, setOtpCode] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [completedTransfer, setCompletedTransfer] =
    useState<CompletedTransfer | null>(null);

  const selectedAccount = accounts.find((account) => account.id === accountId);
  const amountCents = parseAmountToCents(amount);

  useEffect(() => {
    if (!accountId && accounts.length > 0) {
      const defaultAccount = accounts.find(
        (account) =>
          account.accountType === "checking" ||
          account.accountType === "everyday",
      );
      setAccountId((defaultAccount ?? accounts[0]).id);
    }
  }, [accountId, accounts]);

  useEffect(() => {
    if (!auth || !db) {
      setHistoryError("Firebase is not configured.");
      setHistoryLoading(false);
      return;
    }

    const firebaseAuth = auth;
    const firestore = db;
    let stopHistory = () => {};
    const stopAuth = onAuthStateChanged(firebaseAuth, (user) => {
      stopHistory();
      setHistory([]);
      if (!user) {
        setHistoryLoading(false);
        return;
      }

      setHistoryLoading(true);
      setHistoryError("");
      stopHistory = onSnapshot(
        query(
          collection(firestore, "transfers"),
          where("ownerId", "==", user.uid),
        ),
        (snapshot) => {
          const records = snapshot.docs.map((item) => ({
            ...item.data(),
            id: item.id,
          })) as TransferHistoryRecord[];
          records.sort(
            (a, b) =>
              (b.createdAt?.toMillis() ?? 0) -
              (a.createdAt?.toMillis() ?? 0),
          );
          setHistory(records);
          setHistoryLoading(false);
        },
        (snapshotError) => {
          setHistoryError(snapshotError.message);
          setHistoryLoading(false);
        },
      );
    });

    return () => {
      stopAuth();
      stopHistory();
    };
  }, []);

  function validateDetails() {
    const recipient = recipientName.trim();
    const recipientNumber = recipientAccountNumber.trim();
    const routingNumber = recipientRoutingNumber.trim();
    const bank = recipientBank.trim();
    const description = narration.trim();
    if (!selectedAccount || selectedAccount.status !== "Active") {
      return "Choose an active account to transfer from.";
    }
    if (
      recipient.length < 2 ||
      recipient.length > 100 ||
      /[\u0000-\u001f\u007f]/.test(recipient)
    ) {
      return "Enter a recipient name between 2 and 100 characters.";
    }
    if (!/^[A-Za-z0-9][A-Za-z0-9 -]{3,33}$/.test(recipientNumber)) {
      return "Enter a valid recipient account number (4–34 letters or digits).";
    }
    if (!isValidRoutingNumber(routingNumber)) {
      return "Enter a valid 9-digit U.S. routing number.";
    }
    if (
      bank.length < 2 ||
      bank.length > 100 ||
      /[\u0000-\u001f\u007f]/.test(bank)
    ) {
      return "Enter a bank name between 2 and 100 characters.";
    }
    if (description.length > 100 || /[\u0000-\u001f\u007f]/.test(description)) {
      return "Transfer narration must be 100 characters or fewer.";
    }
    if (amountCents === null) {
      return "Enter a valid amount greater than zero with up to two decimal places.";
    }
    if (!Number.isFinite(selectedAccount.balance) || selectedAccount.balance < 0) {
      return "The selected account has an invalid balance.";
    }
    if (Math.round(selectedAccount.balance * 100) < amountCents) {
      return "There is not enough balance in the selected account.";
    }
    return "";
  }

  function reviewTransfer(event: FormEvent) {
    event.preventDefault();
    setError("");
    setNotice("");
    const validationError = validateDetails();
    if (validationError) {
      setError(validationError);
      return;
    }
    setReview(true);
  }

  async function sendTransferOtp() {
    if (!auth?.currentUser) {
      setError("Your sign-in session expired. Please sign in again.");
      return;
    }
    if (!otpApi) {
      setError("Email OTP is not connected. Configure NEXT_PUBLIC_OTP_API_BASE_URL.");
      return;
    }
    const validationError = validateDetails();
    const requestAmountCents = parseAmountToCents(amount);
    if (validationError || requestAmountCents === null) {
      setError(
        validationError ||
          "Enter a valid amount greater than zero with up to two decimal places.",
      );
      setReview(false);
      setOtpStep(false);
      return;
    }

    setBusy(true);
    setError("");
    setNotice("");
    try {
      const response = await fetch(`${otpApi}/transfers/send-otp`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${await auth.currentUser.getIdToken()}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          accountId,
          recipientName: recipientName.trim(),
          recipientAccountNumber: recipientAccountNumber.trim(),
          recipientRoutingNumber: recipientRoutingNumber.trim(),
          recipientBank: recipientBank.trim(),
          narration: narration.trim(),
          amount: requestAmountCents / 100,
        }),
      });
      const data: unknown = await response.json().catch(() => ({}));
      const result =
        data && typeof data === "object"
          ? (data as Record<string, unknown>)
          : {};
      if (!response.ok) {
        throw new Error(
          typeof result.error === "string"
            ? result.error
            : "Could not send the transfer verification code.",
        );
      }
      if (typeof result.challengeId !== "string") {
        throw new Error("The OTP service returned an invalid challenge.");
      }
      setChallengeId(result.challengeId);
      setOtpCode("");
      setOtpStep(true);
      setNotice(`A transfer code was sent to ${auth.currentUser.email}.`);
    } catch (requestError) {
      setError(
        readableError(requestError, "Could not send the transfer verification code."),
      );
    } finally {
      setBusy(false);
    }
  }

  async function completeTransfer(event: FormEvent) {
    event.preventDefault();
    if (!auth?.currentUser) {
      setError("Your sign-in session expired. Please sign in again.");
      return;
    }
    if (!challengeId || !/^\d{6}$/.test(otpCode)) {
      setError("Enter the 6-digit transfer verification code.");
      return;
    }

    setBusy(true);
    setError("");
    setNotice("");
    try {
      const response = await fetch(`${otpApi}/transfers/confirm`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${await auth.currentUser.getIdToken()}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ challengeId, code: otpCode }),
      });
      const data: unknown = await response.json().catch(() => ({}));
      const result =
        data && typeof data === "object"
          ? (data as Record<string, unknown>)
          : {};
      if (!response.ok) {
        throw new Error(
          typeof result.error === "string"
            ? result.error
            : "Could not complete the transfer.",
        );
      }
      if (
        typeof result.transferId !== "string" ||
        typeof result.amount !== "number" ||
        typeof result.currency !== "string" ||
        typeof result.newBalance !== "number"
      ) {
        throw new Error("The transfer service returned an invalid receipt.");
      }
      setCompletedTransfer({
        transferId: result.transferId,
        amount: result.amount,
        currency: result.currency,
        newBalance: result.newBalance,
      });
      setOtpStep(false);
      setReview(false);
      setDone(true);
      setChallengeId("");
      setOtpCode("");
    } catch (confirmError) {
      setError(readableError(confirmError, "Could not complete the transfer."));
    } finally {
      setBusy(false);
    }
  }

  function startAnotherTransfer() {
    setDone(false);
    setReview(false);
    setOtpStep(false);
    setAmount("");
    setRecipientName("");
    setRecipientAccountNumber("");
    setRecipientRoutingNumber("");
    setRecipientBank("");
    setNarration("");
    setChallengeId("");
    setOtpCode("");
    setCompletedTransfer(null);
    setError("");
    setNotice("");
  }

  return (
    <PortalShell
      title="Transfers"
      description="Verify each transfer by email and review its status in your transfer history."
    >
      {(accountsError || historyError || error) && (
        <div className="status-alert">{error || accountsError || historyError}</div>
      )}
      {notice && <div className="profile-feedback success">{notice}</div>}
      <div className="transfer-layout">
        <section className="portal-card transfer-form">
          <div className="transfer-step">
            <span>1</span>
            <b>Details</b>
            <span className="step-line" />
            <span>2</span>
            <b>Review</b>
            <span className="step-line" />
            <span>3</span>
            <b>Email OTP</b>
          </div>

          {done && completedTransfer ? (
            <div className="transfer-result">
              <CheckCircle2 size={48} />
              <h2>Transfer recorded</h2>
              <p>
                {formatMoney(completedTransfer.amount, completedTransfer.currency)} was
                deducted from your account and added to transfer history. This
                prototype does not send money to the recipient&apos;s bank.
              </p>
              <div className="review-row">
                <span>Reference</span>
                <b><code>{completedTransfer.transferId}</code></b>
              </div>
              <div className="review-row">
                <span>New balance</span>
                <b>{formatMoney(completedTransfer.newBalance, completedTransfer.currency)}</b>
              </div>
              <button
                type="button"
                className="bank-button"
                onClick={startAnotherTransfer}
              >
                Start another transfer
              </button>
            </div>
          ) : !review ? (
            <form onSubmit={reviewTransfer} className="bank-form">
              <label>
                From account
                <select
                  required
                  value={accountId}
                  onChange={(event) => setAccountId(event.target.value)}
                  disabled={accountsLoading || accounts.length === 0}
                >
                  {accountsLoading && <option value="">Loading accounts…</option>}
                  {!accountsLoading && accounts.length === 0 && (
                    <option value="">No accounts available</option>
                  )}
                  {accounts.map((account) => (
                    <option value={account.id} key={account.id}>
                      {account.name} · •••• {account.accountNumber.slice(-4)} ·{" "}
                      {formatMoney(account.balance, account.currency)}
                    </option>
                  ))}
                </select>
              </label>
              {selectedAccount && (
                <p className="transfer-available-balance">
                  Available balance:{" "}
                  <b>{formatMoney(selectedAccount.balance, selectedAccount.currency)}</b>
                </p>
              )}
              <label>
                Recipient name
                <input
                  value={recipientName}
                  onChange={(event) => setRecipientName(event.target.value)}
                  required
                  minLength={2}
                  maxLength={100}
                  placeholder="Enter recipient name"
                  autoComplete="name"
                />
              </label>
              <label>
                Recipient account number
                <input
                  inputMode="text"
                  minLength={4}
                  maxLength={34}
                  pattern="[A-Za-z0-9][A-Za-z0-9 -]{3,33}"
                  value={recipientAccountNumber}
                  onChange={(event) => setRecipientAccountNumber(event.target.value)}
                  required
                  placeholder="Enter recipient account number"
                  autoComplete="off"
                />
              </label>
              <label>
                Recipient routing number
                <input
                  inputMode="numeric"
                  type="text"
                  value={recipientRoutingNumber}
                  onChange={(event) =>
                    setRecipientRoutingNumber(
                      event.target.value.replace(/\D/g, "").slice(0, 9),
                    )
                  }
                  required
                  minLength={9}
                  maxLength={9}
                  pattern="\d{9}"
                  placeholder="9-digit routing number"
                  autoComplete="off"
                />
              </label>
              <label>
                Recipient bank
                <input
                  value={recipientBank}
                  onChange={(event) => setRecipientBank(event.target.value)}
                  required
                  minLength={2}
                  maxLength={100}
                  placeholder="Enter recipient bank"
                />
              </label>
              <label>
                Amount
                <input
                  inputMode="decimal"
                  type="text"
                  required
                  pattern="\d{1,10}(\.\d{1,2})?"
                  value={amount}
                  onChange={(event) => setAmount(event.target.value)}
                  placeholder="0.00"
                />
              </label>
              <label>
                Transfer narration (optional)
                <input
                  value={narration}
                  onChange={(event) => setNarration(event.target.value)}
                  placeholder="What is this transfer for?"
                  maxLength={100}
                />
              </label>
              <button
                className="bank-button"
                type="submit"
                disabled={!selectedAccount || accountsLoading}
              >
                Review transfer
              </button>
            </form>
          ) : otpStep ? (
            <form className="transfer-review" onSubmit={completeTransfer}>
              <h2>Verify transfer</h2>
              <p>
                Enter the 6-digit code sent to {auth?.currentUser?.email || "your email"}.
                The code expires in 5 minutes.
              </p>
              <div className="review-row">
                <span>Recipient</span><b>{recipientName}</b>
              </div>
              <div className="review-row">
                <span>Routing number</span><b>{recipientRoutingNumber}</b>
              </div>
              <div className="review-row">
                <span>Recipient account</span>
                <b>•••• {recipientAccountNumber.trim().slice(-4)}</b>
              </div>
              <div className="review-row">
                <span>Amount</span>
                <b>{selectedAccount && amountCents !== null
                  ? formatMoney(amountCents / 100, selectedAccount.currency)
                  : "—"}</b>
              </div>
              <label className="transfer-otp-field">
                Email verification code
                <input
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  pattern="\d{6}"
                  maxLength={6}
                  required
                  value={otpCode}
                  onChange={(event) =>
                    setOtpCode(event.target.value.replace(/\D/g, "").slice(0, 6))
                  }
                  placeholder="000000"
                  autoFocus
                />
              </label>
              <div className="transfer-buttons">
                <button
                  type="button"
                  className="bank-button secondary"
                  disabled={busy}
                  onClick={() => {
                    setOtpStep(false);
                    setChallengeId("");
                    setOtpCode("");
                  }}
                >
                  Back to review
                </button>
                <button className="bank-button" type="submit" disabled={busy}>
                  {busy ? <><Loader2 size={16} className="animate-spin" /> Verifying…</> : "Verify and transfer"}
                </button>
              </div>
              <button
                type="button"
                className="admin-text-button"
                disabled={busy}
                onClick={() => void sendTransferOtp()}
              >
                Resend code
              </button>
            </form>
          ) : (
            <div className="transfer-review">
              <h2>Review transfer</h2>
              <p>Check the details and available balance before requesting an email code.</p>
              <div className="review-row"><span>Recipient</span><b>{recipientName.trim()}</b></div>
              <div className="review-row"><span>Recipient account</span><b>{recipientAccountNumber.trim()}</b></div>
              <div className="review-row"><span>Routing number</span><b>{recipientRoutingNumber.trim()}</b></div>
              <div className="review-row"><span>Recipient bank</span><b>{recipientBank.trim()}</b></div>
              <div className="review-row"><span>From</span><b>{selectedAccount?.name}</b></div>
              <div className="review-row"><span>Available balance</span>
                <b>{selectedAccount ? formatMoney(selectedAccount.balance, selectedAccount.currency) : "—"}</b>
              </div>
              <div className="review-row"><span>Amount</span>
                <b>{selectedAccount && amountCents !== null
                  ? formatMoney(amountCents / 100, selectedAccount.currency)
                  : "—"}</b>
              </div>
              <div className="review-row"><span>Narration</span><b>{narration.trim() || "—"}</b></div>
              <div className="transfer-buttons">
                <button
                  type="button"
                  className="bank-button secondary"
                  onClick={() => {
                    setReview(false);
                    setError("");
                  }}
                >
                  Edit details
                </button>
                <button
                  type="button"
                  className="bank-button"
                  disabled={busy}
                  onClick={() => void sendTransferOtp()}
                >
                  {busy ? <><Loader2 size={16} className="animate-spin" /> Sending code…</> : "Send OTP"}
                </button>
              </div>
            </div>
          )}
        </section>
        <aside className="portal-card transfer-aside">
          <ArrowLeftRight size={28} />
          <h3>Transfer securely</h3>
          <p>Each transfer is checked against your available balance and requires an email OTP.</p>
          <ul>
            <li>Confirm the recipient and account details</li>
            <li>Transfers are recorded in your history</li>
            <li>Never share your OTP with anyone</li>
          </ul>
        </aside>
      </div>

      <section className="portal-card">
        <div className="portal-card-heading">
          <div>
            <h2>Transfer history</h2>
            <p>Completed transfers recorded from your accounts.</p>
          </div>
        </div>
        {historyLoading ? (
          <p className="empty-state">Loading transfer history…</p>
        ) : history.length === 0 ? (
          <p className="empty-state">No transfers have been recorded.</p>
        ) : (
          <div className="portal-table-wrap">
            <table className="portal-table">
              <thead>
                <tr>
                  <th>Date</th><th>Recipient</th><th>Bank / routing / account</th>
                  <th>From account</th><th>Amount</th><th>Status</th><th>Reference</th>
                </tr>
              </thead>
              <tbody>
                {history.map((transfer) => (
                  <tr key={transfer.id}>
                    <td>{formatTransactionDateTime(transfer.createdAt)}</td>
                    <td>
                      {transfer.recipientName}
                      {transfer.narration && <small className="transfer-history-narration">{transfer.narration}</small>}
                    </td>
                    <td>
                      {transfer.recipientBank}
                      <br />
                      <small>Routing: {transfer.recipientRoutingNumber || "—"}</small>
                      <br />
                      <small>Account: •••• {transfer.recipientAccountNumber.slice(-4)}</small>
                    </td>
                    <td>{accounts.find((account) => account.id === transfer.accountId)?.name || "Account"}</td>
                    <td>{formatMoney(transfer.amount, transfer.currency)}</td>
                    <td>{transfer.status}</td>
                    <td><code>{transfer.id}</code></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </PortalShell>
  );
}
