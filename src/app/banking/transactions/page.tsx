"use client";

import { useState } from "react";
import PortalShell from "@/components/banking/portal-shell";
import { CardTitle, Metric } from "@/components/banking/banking-ui";
import {
  formatMoney,
  formatTransactionDate,
  isInCurrentMonth,
  useBankingData,
} from "@/lib/firebase/banking-data";

export default function TransactionsPage() {
  const { accounts, transactions, loading, error } = useBankingData();
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState("all");
  const [accountFilter, setAccountFilter] = useState("all");
  const currency = accounts[0]?.currency ?? transactions[0]?.currency;
  const monthlyCredits = transactions.filter(
    (transaction) =>
      transaction.type === "credit" && isInCurrentMonth(transaction.createdAt),
  );
  const monthlyDebits = transactions.filter(
    (transaction) =>
      transaction.type === "debit" && isInCurrentMonth(transaction.createdAt),
  );
  const filteredTransactions = transactions.filter((transaction) => {
    const matchesSearch = [
      transaction.description,
      transaction.reference,
      transaction.recipientName,
      transaction.recipientBank,
      transaction.recipientRoutingNumber,
      transaction.recipientAccountLast4,
    ]
      .filter(Boolean)
      .join(" ")
      .toLowerCase()
      .includes(search.toLowerCase());
    const matchesType =
      typeFilter === "all" ||
      transaction.type === typeFilter ||
      (typeFilter === "other" && transaction.type === "account_opened");
    const matchesAccount =
      accountFilter === "all" || transaction.accountId === accountFilter;
    return matchesSearch && matchesType && matchesAccount;
  });
  return (
    <PortalShell
      title="Transactions"
      description="Search and review account activity."
    >
      {error && <div className="status-alert">{error}</div>}
      <div className="portal-grid metrics-grid">
        <Metric
          label="CREDITS THIS MONTH"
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
          label="DEBITS THIS MONTH"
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
          label="NET ACTIVITY"
          value={
            loading
              ? "Loading…"
              : currency
                ? formatMoney(
                    monthlyCredits.reduce(
                      (total, transaction) => total + transaction.amount,
                      0,
                    ) -
                      monthlyDebits.reduce(
                        (total, transaction) => total + transaction.amount,
                        0,
                      ),
                    currency,
                  )
                : "—"
          }
          detail="Current month"
          positive
        />
      </div>
      <section className="portal-card">
        <CardTitle
          title="Transaction history"
          subtitle="Activity from your Firebase account."
        />
        <div className="transaction-filter">
          <input
            aria-label="Search transaction description or reference"
            placeholder="Search description or reference"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
          <select
            aria-label="Filter by transaction type"
            value={typeFilter}
            onChange={(event) => setTypeFilter(event.target.value)}
          >
            <option value="all">All transactions</option>
            <option value="credit">Credits</option>
            <option value="debit">Debits</option>
            <option value="other">Account activity</option>
          </select>
          <select
            aria-label="Filter by account"
            value={accountFilter}
            onChange={(event) => setAccountFilter(event.target.value)}
          >
            <option value="all">All accounts</option>
            {accounts.map((account) => (
              <option value={account.id} key={account.id}>
                {account.name}
              </option>
            ))}
          </select>
        </div>
        {filteredTransactions.length > 0 ? (
          <div className="portal-table-wrap">
            <table className="portal-table">
              <thead>
                <tr>
                  {[
                    "Date",
                    "Description",
                    "Recipient details",
                    "Transaction ID",
                    "Type",
                    "Amount",
                    "Status",
                  ].map((heading) => (
                    <th key={heading}>{heading}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {filteredTransactions.map((transaction) => (
                  <tr key={transaction.id}>
                    <td>{formatTransactionDate(transaction.createdAt)}</td>
                    <td>
                      <a
                        className="transaction-detail-link"
                        href={`/banking/transactions/detail?id=${encodeURIComponent(transaction.id)}`}
                      >
                        {transaction.description}
                      </a>
                    </td>
                    <td>
                      {transaction.recipientName ? (
                        <>
                          {transaction.recipientName}
                          <small>
                            {transaction.recipientBank || "Bank"} · Routing{" "}
                            {transaction.recipientRoutingNumber || "—"} · Account ••••{" "}
                            {transaction.recipientAccountLast4 || "—"}
                          </small>
                        </>
                      ) : (
                        "—"
                      )}
                    </td>
                    <td>
                      <a
                        className="transaction-id-link"
                        href={`/banking/transactions/detail?id=${encodeURIComponent(transaction.id)}`}
                      >
                        {transaction.id}
                      </a>
                    </td>
                    <td>
                      {transaction.type === "account_opened"
                        ? "Account opened"
                        : transaction.type === "credit"
                          ? "Credit"
                          : "Debit"}
                    </td>
                    <td>
                      {transaction.type === "credit"
                        ? `+${formatMoney(transaction.amount, transaction.currency)}`
                        : transaction.type === "debit"
                          ? `−${formatMoney(transaction.amount, transaction.currency)}`
                          : formatMoney(transaction.amount, transaction.currency)}
                    </td>
                    <td>{transaction.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="empty-state">
            {loading
              ? "Loading transactions…"
              : transactions.length
                ? "No transactions match your filters."
                : "No transactions yet."}
          </p>
        )}
      </section>
    </PortalShell>
  );
}
