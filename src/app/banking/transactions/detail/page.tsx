"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import PortalShell from "@/components/banking/portal-shell";
import { Status } from "@/components/banking/banking-ui";
import {
  formatMoney,
  formatTransactionDateTime,
  useBankingData,
} from "@/lib/firebase/banking-data";

function TransactionDetail() {
  const searchParams = useSearchParams();
  const transactionId = searchParams.get("id");
  const { accounts, transactions, loading, error } = useBankingData();
  const transaction = transactions.find((item) => item.id === transactionId);
  const account = accounts.find((item) => item.id === transaction?.accountId);

  return (
    <PortalShell
      title="Transaction details"
      description="Complete details for this account activity."
    >
      <a className="back-link" href="/banking/transactions">
        ← Back to transactions
      </a>
      {error && <div className="status-alert">{error}</div>}
      {loading ? (
        <section className="portal-card transaction-detail-card">
          <p className="empty-state">Loading transaction details…</p>
        </section>
      ) : transaction ? (
        <section className="portal-card transaction-detail-card">
          <div className="transaction-detail-heading">
            <div>
              <p className="eyebrow">TRANSACTION</p>
              <h2>{transaction.description}</h2>
            </div>
            <Status value={transaction.status} />
          </div>
          <strong className="transaction-detail-amount">
            {transaction.type === "credit"
              ? "+"
              : transaction.type === "debit"
                ? "−"
                : ""}
            {formatMoney(transaction.amount, transaction.currency)}
          </strong>
          <dl className="transaction-detail-list">
            <div>
              <dt>Transaction ID</dt>
              <dd className="transaction-id-value">{transaction.id}</dd>
            </div>
            <div>
              <dt>Reference</dt>
              <dd className="transaction-id-value">{transaction.reference}</dd>
            </div>
            <div>
              <dt>Date and time</dt>
              <dd>{formatTransactionDateTime(transaction.createdAt)}</dd>
            </div>
            <div>
              <dt>Transaction type</dt>
              <dd>
                {transaction.type === "account_opened"
                  ? "Account opened"
                  : transaction.type === "credit"
                    ? "Credit"
                    : "Debit"}
              </dd>
            </div>
            <div>
              <dt>Account</dt>
              <dd>
                {account
                  ? `${account.name} · •••• ${account.accountNumber.slice(-4)}`
                  : "Account unavailable"}
              </dd>
            </div>
            <div>
              <dt>Currency</dt>
              <dd>{transaction.currency}</dd>
            </div>
            {transaction.recipientName && (
              <>
                <div>
                  <dt>Recipient</dt>
                  <dd>{transaction.recipientName}</dd>
                </div>
                <div>
                  <dt>Recipient bank</dt>
                  <dd>{transaction.recipientBank || "—"}</dd>
                </div>
                <div>
                  <dt>Routing number</dt>
                  <dd>{transaction.recipientRoutingNumber || "—"}</dd>
                </div>
                <div>
                  <dt>Recipient account</dt>
                  <dd>
                    {transaction.recipientAccountLast4
                      ? `•••• ${transaction.recipientAccountLast4}`
                      : "—"}
                  </dd>
                </div>
                {transaction.narration && (
                  <div>
                    <dt>Narration</dt>
                    <dd>{transaction.narration}</dd>
                  </div>
                )}
              </>
            )}
          </dl>
        </section>
      ) : (
        <section className="portal-card transaction-detail-card">
          <h2>Transaction not found</h2>
          <p className="empty-state">
            This transaction could not be found in your Firebase account.
          </p>
        </section>
      )}
    </PortalShell>
  );
}

export default function TransactionDetailPage() {
  return (
    <Suspense
      fallback={
        <PortalShell
          title="Transaction details"
          description="Complete details for this account activity."
        >
          <p className="empty-state">Loading transaction details…</p>
        </PortalShell>
      }
    >
      <TransactionDetail />
    </Suspense>
  );
}
