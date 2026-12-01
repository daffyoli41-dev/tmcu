"use client";

import { useEffect, useState } from "react";
import { onAuthStateChanged } from "firebase/auth";
import {
  collection,
  onSnapshot,
  query,
  type Timestamp,
  where,
} from "firebase/firestore";
import { auth, db } from "@/lib/firebase/client";

export interface BankAccount {
  id: string;
  ownerId: string;
  name: string;
  accountType: "checking" | "everyday" | "savings";
  accountNumber: string;
  balance: number;
  currency: string;
  status: string;
  createdAt?: Timestamp;
}

export interface BankTransaction {
  id: string;
  ownerId: string;
  accountId: string;
  type: "credit" | "debit" | "account_opened";
  description: string;
  transferId?: string;
  recipientName?: string;
  recipientBank?: string;
  recipientRoutingNumber?: string;
  recipientAccountLast4?: string;
  narration?: string;
  amount: number;
  currency: string;
  reference: string;
  status: string;
  createdAt?: Timestamp;
}

function readAmount(value: unknown) {
  if (typeof value === "number") return value;
  if (typeof value === "string" && value.trim() !== "") return Number(value);
  return Number.NaN;
}

export function useBankingData() {
  const [accounts, setAccounts] = useState<BankAccount[]>([]);
  const [transactions, setTransactions] = useState<BankTransaction[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!auth || !db) {
      setError("Firebase is not configured.");
      setLoading(false);
      return;
    }
    const firebaseAuth = auth;
    const firestore = db;

    let unsubscribeAccounts = () => {};
    let unsubscribeTransactions = () => {};
    let accountsLoaded = false;
    let transactionsLoaded = false;

    const unsubscribeAuth = onAuthStateChanged(firebaseAuth, (user) => {
      unsubscribeAccounts();
      unsubscribeTransactions();
      accountsLoaded = false;
      transactionsLoaded = false;
      setAccounts([]);
      setTransactions([]);

      if (!user) {
        setLoading(false);
        return;
      }

      setLoading(true);
      setError(null);
      const finishLoading = () => {
        if (accountsLoaded && transactionsLoaded) setLoading(false);
      };

      unsubscribeAccounts = onSnapshot(
        query(
          collection(firestore, "accounts"),
          where("ownerId", "==", user.uid),
        ),
        (snapshot) => {
          const records = snapshot.docs.map((account) => {
            const data = account.data();
            return {
              ...data,
              id: account.id,
              balance: readAmount(data.balance),
            } as BankAccount;
          });
          setAccounts(records);
          accountsLoaded = true;
          finishLoading();
        },
        (snapshotError) => {
          setError(snapshotError.message);
          setLoading(false);
        },
      );

      unsubscribeTransactions = onSnapshot(
        query(
          collection(firestore, "transactions"),
          where("ownerId", "==", user.uid),
        ),
        (snapshot) => {
          const records = snapshot.docs
            .map((transaction) => {
              const data = transaction.data();
              return {
                ...data,
                id: transaction.id,
                amount: readAmount(data.amount),
              } as BankTransaction;
            });
          records.sort(
            (a, b) =>
              (b.createdAt?.toMillis() ?? 0) -
              (a.createdAt?.toMillis() ?? 0),
          );
          setTransactions(records);
          transactionsLoaded = true;
          finishLoading();
        },
        (snapshotError) => {
          setError(snapshotError.message);
          setLoading(false);
        },
      );
    });

    return () => {
      unsubscribeAuth();
      unsubscribeAccounts();
      unsubscribeTransactions();
    };
  }, []);

  return { accounts, transactions, loading, error };
}

export function formatMoney(amount: number, currency: string) {
  if (!Number.isFinite(amount)) return "—";
  return new Intl.NumberFormat(undefined, {
    style: "currency",
    currency,
  }).format(amount);
}

export function formatTransactionDate(createdAt?: Timestamp) {
  return createdAt
    ? new Intl.DateTimeFormat(undefined, {
        month: "short",
        day: "numeric",
        year: "numeric",
      }).format(createdAt.toDate())
    : "—";
}

export function formatTransactionDateTime(createdAt?: Timestamp) {
  return createdAt
    ? new Intl.DateTimeFormat(undefined, {
        dateStyle: "medium",
        timeStyle: "short",
      }).format(createdAt.toDate())
    : "—";
}

export function isInCurrentMonth(createdAt?: Timestamp) {
  if (!createdAt) return false;
  const date = createdAt.toDate();
  const now = new Date();
  return (
    date.getFullYear() === now.getFullYear() &&
    date.getMonth() === now.getMonth()
  );
}
