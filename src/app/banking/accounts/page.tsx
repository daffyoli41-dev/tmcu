"use client";

import PortalShell from "@/components/banking/portal-shell";
import { CardTitle, Metric, Status } from "@/components/banking/banking-ui";
import { ArrowRight, Download, Wallet } from "lucide-react";
import { formatMoney, useBankingData } from "@/lib/firebase/banking-data";

export default function AccountsPage() {
  const { accounts, loading, error } = useBankingData();
  const totalBalance = accounts.reduce(
    (total, account) => total + account.balance,
    0,
  );
  const currency = accounts[0]?.currency;
  const checkingCount = accounts.filter(
    (account) =>
      account.accountType === "checking" || account.accountType === "everyday",
  ).length;
  const savingsCount = accounts.filter(
    (account) => account.accountType === "savings",
  ).length;

  return (
    <PortalShell
      title="Accounts"
      description="Manage your deposit accounts and review account details."
    >
      {error && <div className="status-alert">{error}</div>}
      <div className="portal-grid metrics-grid">
        <Metric
          label="TOTAL BALANCE"
          value={
            loading
              ? "Loading…"
              : currency
                ? formatMoney(totalBalance, currency)
                : "—"
          }
          detail="Across your accounts"
        />
        <Metric
          label="AVAILABLE"
          value={
            loading
              ? "Loading…"
              : currency
                ? formatMoney(totalBalance, currency)
                : "—"
          }
          detail="Current account balances"
        />
        <Metric
          label="ACCOUNTS"
          value={loading ? "Loading…" : String(accounts.length)}
          detail={`${checkingCount} checking · ${savingsCount} savings`}
        />
      </div>
      <div className="portal-card">
        <CardTitle
          title="Deposit accounts"
          subtitle="Account information is masked for your security."
        />
        {accounts.map((account) => (
          <div className="account-detail-card" key={account.id}>
            <div className="account-detail-top">
              <div
                className={`account-symbol ${account.accountType === "savings" ? "savings" : ""}`}
              >
                <Wallet />
              </div>
              <div>
                <h3>{account.name}</h3>
                <p>
                  {account.accountType === "savings" ? "Savings" : "Checking"}{" "}
                  account · {account.currency}
                </p>
              </div>
              <Status value={account.status} />
            </div>
            <div className="account-number">
              Account number <b>•••• •••• {account.accountNumber.slice(-4)}</b>
            </div>
            <strong className="account-balance">
              {formatMoney(account.balance, account.currency)}
            </strong>
            <small>Available balance</small>
            <div className="account-detail-actions">
              <a href="/banking/transactions">
                Activity <ArrowRight size={16} />
              </a>
              <button type="button" onClick={() => window.print()}>
                <Download size={16} /> Print account details
              </button>
            </div>
          </div>
        ))}
        {!loading && accounts.length === 0 && (
          <p className="empty-state">No accounts are connected to this profile.</p>
        )}
        {loading && <p className="empty-state">Loading your accounts…</p>}
      </div>
    </PortalShell>
  );
}
