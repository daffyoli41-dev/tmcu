"use client";

import { useEffect, useState } from "react";
import { onAuthStateChanged } from "firebase/auth";
import {
  collection,
  doc,
  getDoc,
  onSnapshot,
  query,
  serverTimestamp,
  type Timestamp,
  where,
  writeBatch,
} from "firebase/firestore";
import { auth, db } from "@/lib/firebase/client";

export interface BankCard {
  id: string;
  ownerId: string;
  accountId: string;
  cardholderName: string;
  cardType: string;
  last4: string;
  status: "Active" | "Frozen" | "Reported lost" | "Replaced";
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export type CardActionType =
  | "issued"
  | "freeze"
  | "unfreeze"
  | "report_lost"
  | "replace";

export interface BankCardAction {
  id: string;
  ownerId: string;
  cardId: string;
  action: CardActionType;
  newCardId?: string;
  createdAt?: Timestamp;
}

export function useCardsData() {
  const [ownerId, setOwnerId] = useState<string | null>(null);
  const [cards, setCards] = useState<BankCard[]>([]);
  const [actions, setActions] = useState<BankCardAction[]>([]);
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
    let unsubscribeCards = () => {};
    let unsubscribeActions = () => {};

    const unsubscribeAuth = onAuthStateChanged(firebaseAuth, (user) => {
      unsubscribeCards();
      unsubscribeActions();
      setOwnerId(user?.uid ?? null);
      setCards([]);
      setActions([]);

      if (!user) {
        setLoading(false);
        return;
      }

      setLoading(true);
      setError(null);
      let cardsLoaded = false;
      let actionsLoaded = false;
      const finishLoading = () => {
        if (cardsLoaded && actionsLoaded) setLoading(false);
      };

      unsubscribeCards = onSnapshot(
        query(collection(firestore, "cards"), where("ownerId", "==", user.uid)),
        (snapshot) => {
          setCards(
            snapshot.docs.map((card) => ({
              ...card.data(),
              id: card.id,
            })) as BankCard[],
          );
          cardsLoaded = true;
          finishLoading();
        },
        (snapshotError) => {
          setError(snapshotError.message);
          setLoading(false);
        },
      );

      unsubscribeActions = onSnapshot(
        query(
          collection(firestore, "cardActions"),
          where("ownerId", "==", user.uid),
        ),
        (snapshot) => {
          const records = snapshot.docs.map((action) => ({
            ...action.data(),
            id: action.id,
          })) as BankCardAction[];
          records.sort(
            (a, b) =>
              (b.createdAt?.toMillis() ?? 0) -
              (a.createdAt?.toMillis() ?? 0),
          );
          setActions(records);
          actionsLoaded = true;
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
      unsubscribeCards();
      unsubscribeActions();
    };
  }, []);

  return { ownerId, cards, actions, loading, error };
}

export async function saveCardAction(
  card: BankCard,
  ownerId: string,
  action: Exclude<CardActionType, "issued">,
) {
  if (!db) throw new Error("Firebase is not configured.");

  const batch = writeBatch(db);
  const cardRef = doc(db, "cards", card.id);
  const actionRef = doc(collection(db, "cardActions"));
  const updatedAt = serverTimestamp();

  if (action === "replace") {
    const profileSnapshot = await getDoc(doc(db, "users", ownerId));
    const cardholderName = profileSnapshot.data()?.fullName;
    if (typeof cardholderName !== "string" || !cardholderName.trim()) {
      throw new Error("Add your full name to your profile before replacing this card.");
    }
    const replacementRef = doc(collection(db, "cards"));
    batch.update(cardRef, { status: "Replaced", updatedAt });
    batch.set(replacementRef, {
      ownerId,
      accountId: card.accountId,
      cardholderName: cardholderName.trim(),
      cardType: card.cardType,
      last4: replacementRef.id.slice(-4).toUpperCase(),
      status: "Active",
      createdAt: serverTimestamp(),
    });
    batch.set(actionRef, {
      ownerId,
      cardId: card.id,
      newCardId: replacementRef.id,
      action,
      createdAt: serverTimestamp(),
    });
    batch.set(doc(collection(db, "cardActions")), {
      ownerId,
      cardId: replacementRef.id,
      action: "issued",
      createdAt: serverTimestamp(),
    });
  } else {
    const status =
      action === "freeze"
        ? "Frozen"
        : action === "unfreeze"
          ? "Active"
          : "Reported lost";
    batch.update(cardRef, { status, updatedAt });
    batch.set(actionRef, {
      ownerId,
      cardId: card.id,
      action,
      createdAt: serverTimestamp(),
    });
  }

  await batch.commit();
}

