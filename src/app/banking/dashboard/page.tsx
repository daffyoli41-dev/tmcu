"use client";

import PortalShell from "@/components/banking/portal-shell";
import {
  CardTitle,
  Metric,
} from "@/components/banking/banking-ui";
import { ArrowRight, ArrowUpRight, Wallet } from "lucide-react";
import {
  formatMoney,
  formatTransactionDate,
  isInCurrentMonth,
  useBankingData,
} from "@/lib/firebase/banking-data";

export default function DashboardPage() {
  const { accounts, transactions, loading, error } = useBankingData();
  const totalBalance = accounts.reduce(
    (total, account) => total + account.balance,
    0,
  );
  const monthlyCredits = transactions.filter(
    (transaction) =>
      transaction.type === "credit" && isInCurrentMonth(transaction.createdAt),
  );
  const monthlyDebits = transactions.filter(
    (transaction) =>
      transaction.type === "debit" && isInCurrentMonth(transaction.createdAt),
  );
  const currency = accounts[0]?.currency ?? transactions[0]?.currency;
  return (
    <PortalShell
      title="Overview"
      description="A clear view of your banking activity."
    >
      {error && <div className="status-alert">{error}</div>}
      <div className="portal-grid metrics-grid">
        <Metric
          label="TOTAL BALANCE"
          value={
            loading
              ? "Loading…"
              : accounts.length > 0 && currency
                ? formatMoney(totalBalance, currency)
                : "—"
          }
          detail={
            loading
              ? "Loading accounts"
              : `Across ${accounts.length} account${accounts.length === 1 ? "" : "s"}`
          }
        />
        <Metric
          label="INCOME THIS MONTH"
          value={
            loading
              ? "Loading…"
              : currency
                ? formatMoney(
                    monthlyCredits.reduce(
                      (total, transaction) => total + transaction.amount,
                      0,
                    ),
                    currency,
                  )
                : "—"
          }
          detail={`${monthlyCredits.length} recorded credit${monthlyCredits.length === 1 ? "" : "s"}`}
          positive
        />
        <Metric
          label="SPENDING THIS MONTH"
          value={
            loading
              ? "Loading…"
              : currency
                ? formatMoney(
                    monthlyDebits.reduce(
                      (total, transaction) => total + transaction.amount,
                      0,
                    ),
                    currency,
                  )
                : "—"
          }
          detail={`${monthlyDebits.length} recorded debit${monthlyDebits.length === 1 ? "" : "s"}`}
        />
        <Metric
          label="ACCOUNTS"
          value={loading ? "Loading…" : String(accounts.length)}
          detail="Checking and savings accounts"
          positive
        />
      </div>
      <div className="portal-grid overview-grid">
        <section className="portal-card">
          <CardTitle title="Your accounts" />
          {accounts.map((account) => (
            <div className="account-preview" key={account.id}>
              <div
                className={`account-symbol ${account.accountType === "savings" ? "savings" : ""}`}
              >
                <Wallet />
              </div>
              <div>
                <b>{account.name}</b>
                <small>
                  {account.accountType === "savings" ? "Savings" : "Checking"}{" "}
                  account · •••• {account.accountNumber.slice(-4)}
                </small>
              </div>
              <strong>{formatMoney(account.balance, account.currency)}</strong>
            </div>
          ))}
          {!loading && accounts.length === 0 && (
            <p className="empty-state">No accounts are connected to this profile.</p>
          )}
          {loading && <p className="empty-state">Loading your accounts…</p>}
          <div className="quick-actions">
            <a href="/banking/transfers">
              <ArrowUpRight /> Transfer funds
            </a>
          </div>
        </section>
        <section className="portal-card">
          <CardTitle title="Recent activity" />
          {transactions.length > 0 ? (
            <div className="portal-table-wrap">
              <table className="portal-table">
                <thead>
                  <tr>
                    <th>Description</th>
                    <th>Date</th>
                    <th>Amount</th>
                  </tr>
                </thead>
                <tbody>
                  {transactions.slice(0, 5).map((transaction) => (
                    <tr key={transaction.id}>
                      <td>
                        <a
                          className="transaction-detail-link"
                          href={`/banking/transactions/${transaction.id}`}
                        >
                          {transaction.description}
                        </a>
                      </td>
                      <td>
                        {formatTransactionDate(transaction.createdAt)}
                      </td>
                      <td>
                        {transaction.type === "credit"
                          ? `+${formatMoney(transaction.amount, transaction.currency)}`
                          : transaction.type === "debit"
                            ? `−${formatMoney(transaction.amount, transaction.currency)}`
                            : formatMoney(transaction.amount, transaction.currency)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="empty-state">
              {loading ? "Loading recent activity…" : "No transactions yet."}
            </p>
          )}
          <a className="text-link" href="/banking/transactions">
            View transactions <ArrowRight size={15} />
          </a>
        </section>
      </div>
      <section className="portal-card">
        <CardTitle title="Helpful shortcuts" />
        <div className="shortcut-grid">
          <a href="/banking/accounts">
            <Wallet />
            Account details
            <ArrowRight />
          </a>
          <a href="/banking/cards">
            <ArrowRight />
            Manage cards
            <ArrowRight />
          </a>
          <a href="/banking/statements">
            <ArrowRight />
            Download statements
            <ArrowRight />
          </a>
          <a href="/banking/settings">
            <ArrowRight />
            Security settings
            <ArrowRight />
          </a>
        </div>
      </section>
    </PortalShell>
  );
}
