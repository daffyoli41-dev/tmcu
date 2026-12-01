import type { User } from "firebase/auth";
import {
  collection,
  doc,
  getDocs,
  query,
  runTransaction,
  serverTimestamp,
  where,
} from "firebase/firestore";
import { db } from "@/lib/firebase/client";
import { createRandomId } from "@/lib/random-id";

export function createDefaultUserProfile(
  user: Pick<User, "uid" | "email" | "displayName">,
  accountIds: string[] = [],
  cardIds: string[] = [],
) {
  return {
    uid: user.uid,
    fullName: user.displayName || "",
    email: user.email || "",
    phoneNumber: "",
    dateOfBirth: "",
    gender: "",
    addressLine1: "",
    addressLine2: "",
    city: "",
    state: "",
    country: "",
    postalCode: "",
    accountStatus: "Active",
    accountType: "Personal banking",
    accountIds,
    cardIds,
    dateJoined: serverTimestamp(),
    createdAt: serverTimestamp(),
  };
}

function hasSameIds(value: unknown, expectedIds: string[]) {
  if (
    !Array.isArray(value) ||
    value.some((id) => typeof id !== "string") ||
    value.length !== expectedIds.length
  ) {
    return false;
  }
  const actual = [...value].sort();
  const expected = [...expectedIds].sort();
  return actual.every((id, index) => id === expected[index]);
}

export async function ensureUserProfile(user: User) {
  if (!db) throw new Error("Firebase is not configured.");
  const firestore = db;

  const userRef = doc(firestore, "users", user.uid);
  const [accounts, cards] = await Promise.all([
    getDocs(
      query(collection(firestore, "accounts"), where("ownerId", "==", user.uid)),
    ),
    getDocs(query(collection(firestore, "cards"), where("ownerId", "==", user.uid))),
  ]);
  const accountRecords = new Map(
    accounts.docs.map((account) => [account.id, account.data()]),
  );
  const cardIds = new Set(cards.docs.map((card) => card.id));

  const checkingRef = doc(firestore, "accounts", createRandomId());
  const checkingOpeningRef = doc(firestore, "transactions", createRandomId());
  const savingsRef = doc(firestore, "accounts", createRandomId());
  const savingsOpeningRef = doc(firestore, "transactions", createRandomId());
  const cardRef = doc(firestore, "cards", createRandomId());
  const cardActionRef = doc(firestore, "cardActions", createRandomId());

  await runTransaction(firestore, async (transaction) => {
    const profileSnapshot = await transaction.get(userRef);
    const profile = profileSnapshot.exists() ? profileSnapshot.data() : null;
    const profileAccountIds = Array.isArray(profile?.accountIds)
      ? [...new Set(profile.accountIds.filter((id): id is string => typeof id === "string"))]
      : [];
    const profileCardIds = Array.isArray(profile?.cardIds)
      ? [...new Set(profile.cardIds.filter((id): id is string => typeof id === "string"))]
      : [];

    const missingAccountRefs = profileAccountIds.filter(
      (id) => !accountRecords.has(id),
    );
    const referencedAccounts = await Promise.all(
      missingAccountRefs.map((id) =>
        transaction.get(doc(firestore, "accounts", id)),
      ),
    );
    for (const account of referencedAccounts) {
      if (account.exists() && account.data().ownerId === user.uid) {
        accountRecords.set(account.id, account.data());
      }
    }

    const missingCardRefs = profileCardIds.filter((id) => !cardIds.has(id));
    const referencedCards = await Promise.all(
      missingCardRefs.map((id) =>
        transaction.get(doc(firestore, "cards", id)),
      ),
    );
    for (const card of referencedCards) {
      if (card.exists() && card.data().ownerId === user.uid) {
        cardIds.add(card.id);
      }
    }

    const accountEntries = [...accountRecords.entries()];
    const checkingAccount =
      accountEntries.find(([, account]) => account.accountType === "checking") ??
      accountEntries.find(([, account]) => account.accountType === "everyday");
    const savingsAccount = accountEntries.find(
      ([, account]) => account.accountType === "savings",
    );
    const accountIds = [...accountRecords.keys()];
    const cardholderName =
      (typeof profile?.fullName === "string" && profile.fullName.trim()) ||
      user.displayName?.trim() ||
      user.email?.split("@")[0] ||
      "";

    if (!checkingAccount) {
      transaction.set(checkingRef, {
        ownerId: user.uid,
        name: "Trust Mark Checking",
        accountType: "checking",
        accountNumber: checkingRef.id,
        balance: 0,
        currency: "USD",
        status: "Active",
        createdAt: serverTimestamp(),
      });
      transaction.set(checkingOpeningRef, {
        ownerId: user.uid,
        accountId: checkingRef.id,
        type: "account_opened",
        description: "Account opened",
        amount: 0,
        currency: "USD",
        reference: checkingOpeningRef.id,
        status: "Completed",
        createdAt: serverTimestamp(),
      });
      accountIds.push(checkingRef.id);
    }

    if (!savingsAccount) {
      transaction.set(savingsRef, {
        ownerId: user.uid,
        name: "Trust Mark Savings",
        accountType: "savings",
        accountNumber: savingsRef.id,
        balance: 0,
        currency: "USD",
        status: "Active",
        createdAt: serverTimestamp(),
      });
      transaction.set(savingsOpeningRef, {
        ownerId: user.uid,
        accountId: savingsRef.id,
        type: "account_opened",
        description: "Account opened",
        amount: 0,
        currency: "USD",
        reference: savingsOpeningRef.id,
        status: "Completed",
        createdAt: serverTimestamp(),
      });
      accountIds.push(savingsRef.id);
    }

    const linkedCheckingId = checkingAccount?.[0] ?? checkingRef.id;
    if (cardIds.size === 0) {
      transaction.set(cardRef, {
        ownerId: user.uid,
        accountId: linkedCheckingId,
        cardholderName,
        cardType: "debit",
        last4: cardRef.id.slice(-4).toUpperCase(),
        status: "Active",
        createdAt: serverTimestamp(),
      });
      transaction.set(cardActionRef, {
        ownerId: user.uid,
        cardId: cardRef.id,
        action: "issued",
        createdAt: serverTimestamp(),
      });
      cardIds.add(cardRef.id);
    }

    const allCardIds = [...cardIds];
    if (!profile) {
      transaction.set(
        userRef,
        createDefaultUserProfile(
          {
            uid: user.uid,
            email: user.email,
            displayName: cardholderName,
          },
          accountIds,
          allCardIds,
        ),
      );
      return;
    }

    const profileUpdates: {
      fullName?: string;
      accountIds?: string[];
      cardIds?: string[];
    } = {};
    if (profile.fullName !== cardholderName) {
      profileUpdates.fullName = cardholderName;
    }
    if (!hasSameIds(profile.accountIds, accountIds)) {
      profileUpdates.accountIds = accountIds;
    }
    if (!hasSameIds(profile.cardIds, allCardIds)) {
      profileUpdates.cardIds = allCardIds;
    }
    if (Object.keys(profileUpdates).length > 0) {
      transaction.update(userRef, profileUpdates);
    }
  });
}
