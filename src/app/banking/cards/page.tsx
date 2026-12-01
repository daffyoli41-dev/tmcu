"use client";

import { useState } from "react";
import PortalShell from "@/components/banking/portal-shell";
import { CardTitle, Status } from "@/components/banking/banking-ui";
import {
  type BankCard,
  type CardActionType,
  saveCardAction,
  useCardsData,
} from "@/lib/firebase/card-data";
import {
  formatTransactionDateTime,
  useBankingData,
} from "@/lib/firebase/banking-data";
import { CreditCard, Lock, RotateCcw, ShieldCheck, Unlock } from "lucide-react";

function actionLabel(action: CardActionType) {
  switch (action) {
    case "issued":
      return "Card issued";
    case "freeze":
      return "Card frozen";
    case "unfreeze":
      return "Card unfrozen";
    case "report_lost":
      return "Card reported lost";
    case "replace":
      return "Card replaced";
  }
}

export default function CardsPage() {
  const { ownerId, cards, actions, loading, error } = useCardsData();
  const { accounts } = useBankingData();
  const [pendingCardId, setPendingCardId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  async function handleAction(
    card: BankCard,
    action: Exclude<CardActionType, "issued">,
  ) {
    if (!ownerId) return;
    setPendingCardId(card.id);
    setActionError(null);
    try {
      await saveCardAction(card, ownerId, action);
    } catch (error) {
      setActionError(
        error instanceof Error ? error.message : "Unable to update this card.",
      );
    } finally {
      setPendingCardId(null);
    }
  }

  return (
    <PortalShell
      title="Cards"
      description="View your card and manage its saved controls."
    >
      {error && <div className="status-alert">{error}</div>}
      {actionError && <div className="status-alert">{actionError}</div>}
      <section className="portal-card">
        <CardTitle
          title="Your cards"
        />
        {loading && <p className="empty-state">Loading your cards…</p>}
        {!loading && cards.length === 0 && (
          <p className="empty-state">
            No card is available. Sign in again to restore your account setup.
          </p>
        )}
        {cards.map((card) => {
          const linkedAccount = accounts.find(
            (account) => account.id === card.accountId,
          );
          const busy = pendingCardId === card.id;
          const unavailable = card.status === "Replaced";

          return (
            <div className="cards-grid" key={card.id}>
              <div className="bank-card-visual">
                <div className="card-visual-top">
                  <span>TRUST MARK CREDIT UNION</span>
                  <CreditCard />
                </div>
                <div className="card-chip" />
                <div className="card-number">
                  •••• •••• •••• {card.last4}
                </div>
                <div className="card-visual-bottom">
                  <span>
                    {card.cardholderName.toUpperCase()}
                    <br />
                    <small>SIMULATED DEBIT CARD</small>
                  </span>
                  <b>TRUST MARK</b>
                </div>
              </div>
              <div className="card-details">
                <div className="card-detail-head">
                  <div>
                    <h3>{card.cardholderName} Debit</h3>
                    <p>Card ending in {card.last4}</p>
                  </div>
                  <Status value={card.status} />
                </div>
                <div className="card-detail-line">
                  <span>Linked account</span>
                  <b>
                    {linkedAccount
                      ? `${linkedAccount.name} · •••• ${linkedAccount.accountNumber.slice(-4)}`
                      : "Account unavailable"}
                  </b>
                </div>
                <div className="card-detail-line">
                  <span>Card ID</span>
                  <code className="card-record-id">{card.id}</code>
                </div>
                <div className="card-controls">
                  {card.status === "Active" && (
                    <button
                      disabled={busy}
                      onClick={() => handleAction(card, "freeze")}
                    >
                      <Lock />
                      Freeze card
                    </button>
                  )}
                  {card.status === "Frozen" && (
                    <button
                      disabled={busy}
                      onClick={() => handleAction(card, "unfreeze")}
                    >
                      <Unlock />
                      Unfreeze card
                    </button>
                  )}
                  {!unavailable && card.status !== "Reported lost" && (
                    <button
                      disabled={busy}
                      onClick={() => handleAction(card, "report_lost")}
                    >
                      <ShieldCheck />
                      Report lost
                    </button>
                  )}
                  {!unavailable && (
                    <button
                      disabled={busy}
                      onClick={() => handleAction(card, "replace")}
                    >
                      <RotateCcw />
                      Replace card
                    </button>
                  )}
                </div>
                {busy && <p className="card-notice">Saving card action…</p>}
              </div>
            </div>
          );
        })}
      </section>
      <section className="portal-card">
        <CardTitle
          title="Card activity"
          subtitle="Recent card actions saved in Firebase."
        />
        {actions.length > 0 ? (
          <div className="card-action-list">
            {actions.slice(0, 10).map((action) => (
              <div className="card-action-row" key={action.id}>
                <div>
                  <b>{actionLabel(action.action)}</b>
                  <small>Card ID · {action.cardId}</small>
                </div>
                <time>{formatTransactionDateTime(action.createdAt)}</time>
              </div>
            ))}
          </div>
        ) : (
          <p className="empty-state">
            {loading ? "Loading card activity…" : "No card activity recorded."}
          </p>
        )}
      </section>
    </PortalShell>
  );
}
