"use client";

import { useState } from "react";
import PortalShell from "@/components/banking/portal-shell";
import { CardTitle, DataTable, Status } from "@/components/banking/banking-ui";
import { Calendar, FileText } from "lucide-react";
import {
  formatMoney,
  formatTransactionDate,
  useBankingData,
} from "@/lib/firebase/banking-data";

export default function StatementsPage() {
  const { accounts, transactions, loading, error } = useBankingData();
  const [expandedStatement, setExpandedStatement] = useState<string | null>(
    null,
  );

  const statements = accounts
    .flatMap((account) => {
      const byPeriod = new Map<
        string,
        { label: string; transactions: typeof transactions }
      >();

      for (const transaction of transactions) {
        if (transaction.accountId !== account.id || !transaction.createdAt) {
          continue;
        }
        const date = transaction.createdAt.toDate();
        const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
        const period = byPeriod.get(key) ?? {
          label: new Intl.DateTimeFormat(undefined, {
            month: "long",
            year: "numeric",
          }).format(date),
          transactions: [],
        };
        period.transactions.push(transaction);
        byPeriod.set(key, period);
      }

      return [...byPeriod.entries()].map(([periodKey, period]) => ({
        id: `${account.id}-${periodKey}`,
        account,
        periodKey,
        label: period.label,
        transactions: period.transactions.sort(
          (a, b) =>
            (b.createdAt?.toMillis() ?? 0) - (a.createdAt?.toMillis() ?? 0),
        ),
      }));
    })
    .sort((a, b) => b.periodKey.localeCompare(a.periodKey));

  return (
    <PortalShell
      title="Statements & documents"
      description="Account statements generated from your Firebase transaction history."
    >
      {error && <div className="status-alert">{error}</div>}
      <section className="portal-card">
        <CardTitle
          title="Available statements"
          subtitle="Statements are grouped by account and activity month."
        />
        {loading && <p className="empty-state">Loading your statements…</p>}
        {!loading && statements.length === 0 && (
          <p className="empty-state">
            No statements are available yet. Statements will appear when
            transactions are recorded for your accounts.
          </p>
        )}
        {statements.map((statement) => {
          const credits = statement.transactions
            .filter((transaction) => transaction.type === "credit")
            .reduce((total, transaction) => total + transaction.amount, 0);
          const debits = statement.transactions
            .filter((transaction) => transaction.type === "debit")
            .reduce((total, transaction) => total + transaction.amount, 0);
          const expanded = expandedStatement === statement.id;

          return (
            <div className="statement-entry" key={statement.id}>
              <div className="statement-row">
                <div className="statement-icon">
                  <FileText />
                </div>
                <div className="statement-info">
                  <b>{statement.label}</b>
                  <span>{statement.account.name}</span>
                  <small>
                    {statement.transactions.length} transaction
                    {statement.transactions.length === 1 ? "" : "s"} · Latest
                    activity{" "}
                    {formatTransactionDate(statement.transactions[0]?.createdAt)}
                  </small>
                </div>
                <Status value="Available" />
                <button
                  type="button"
                  aria-expanded={expanded}
                  onClick={() =>
                    setExpandedStatement(expanded ? null : statement.id)
                  }
                >
                  {expanded ? "Hide details" : "View details"}
                </button>
              </div>
              {expanded && (
                <div className="statement-details">
                  <div className="statement-summary">
                    <div>
                      <small>Credits</small>
                      <b>{formatMoney(credits, statement.account.currency)}</b>
                    </div>
                    <div>
                      <small>Debits</small>
                      <b>{formatMoney(debits, statement.account.currency)}</b>
                    </div>
                  </div>
                  <DataTable
                    headers={["Date", "Description", "Type", "Amount", "Status"]}
                    rows={statement.transactions.map((transaction) => [
                      formatTransactionDate(transaction.createdAt),
                      transaction.description,
                      transaction.type === "account_opened"
                        ? "Account opened"
                        : transaction.type === "credit"
                          ? "Credit"
                          : "Debit",
                      transaction.type === "credit"
                        ? `+${formatMoney(transaction.amount, transaction.currency)}`
                        : transaction.type === "debit"
                          ? `−${formatMoney(transaction.amount, transaction.currency)}`
                          : formatMoney(transaction.amount, transaction.currency),
                      transaction.status,
                    ])}
                  />
                </div>
              )}
            </div>
          );
        })}
      </section>
    
    </PortalShell>
  );
}
