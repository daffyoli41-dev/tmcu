"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import {
  browserLocalPersistence,
  onAuthStateChanged,
  setPersistence,
  signInWithEmailAndPassword,
  signOut,
  type User,
} from "firebase/auth";
import {
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  runTransaction,
  serverTimestamp,
  Timestamp,
  where,
  type Firestore,
} from "firebase/firestore";
import { CardTitle, Status } from "@/components/banking/banking-ui";
import { ADMIN_UID } from "@/lib/firebase/admin-access";
import { auth, db } from "@/lib/firebase/client";
import { formatMoney } from "@/lib/firebase/banking-data";
import { createRandomId } from "@/lib/random-id";

type AdminUserSummary = {
  uid: string;
  fullName?: string;
  email?: string;
  phoneNumber?: string;
};

type AdminAccount = {
  id: string;
  name: string;
  accountType: string;
  accountNumber: string;
  balance: number;
  currency: string;
  status: string;
};

type AdminCard = {
  id: string;
  accountId: string;
  cardholderName: string;
  last4: string;
  status: string;
};

type AdminTransaction = {
  id: string;
  accountId: string;
  type: string;
  description: string;
  amount: number;
  currency: string;
  reference: string;
  status: string;
  createdAt?: Timestamp;
};

type AdminUserDetails = {
  uid: string;
  profile: Record<string, unknown>;
  accounts: AdminAccount[];
  cards: AdminCard[];
  transactions: AdminTransaction[];
};

type ImportRow = {
  accountId: string;
  type: "credit" | "debit";
  description: string;
  amount: number;
  reference?: string;
  createdAt?: Date;
  transactionId: string;
};

function displayValue(value: unknown) {
  if (value === undefined || value === null || value === "") return "—";
  if (value instanceof Timestamp) {
    return new Intl.DateTimeFormat(undefined, {
      dateStyle: "medium",
      timeStyle: "short",
    }).format(value.toDate());
  }
  if (value instanceof Date) return value.toLocaleString();
  if (typeof value === "object") return JSON.stringify(value);
  return String(value);
}

function formatDateTime(value?: Timestamp) {
  return value
    ? new Intl.DateTimeFormat(undefined, {
        dateStyle: "medium",
        timeStyle: "short",
      }).format(value.toDate())
    : "—";
}

function errorMessage(error: unknown, fallback: string) {
  return error instanceof Error ? error.message : fallback;
}

async function fetchAdminUsers(firestore: Firestore) {
  const snapshot = await getDocs(collection(firestore, "users"));
  return snapshot.docs
    .map((user) => {
      const profile = user.data();
      return {
        uid: user.id,
        fullName: typeof profile.fullName === "string" ? profile.fullName : "",
        email: typeof profile.email === "string" ? profile.email : "",
        phoneNumber:
          typeof profile.phoneNumber === "string" ? profile.phoneNumber : "",
      };
    })
    .sort((a, b) => (a.fullName || a.email).localeCompare(b.fullName || b.email));
}

async function fetchAdminUserDetails(firestore: Firestore, uid: string) {
  const [profileSnapshot, accountSnapshot, cardSnapshot, transactionSnapshot] =
    await Promise.all([
      getDoc(doc(firestore, "users", uid)),
      getDocs(
        query(collection(firestore, "accounts"), where("ownerId", "==", uid)),
      ),
      getDocs(query(collection(firestore, "cards"), where("ownerId", "==", uid))),
      getDocs(
        query(
          collection(firestore, "transactions"),
          where("ownerId", "==", uid),
        ),
      ),
    ]);

  if (!profileSnapshot.exists()) {
    throw new Error("The selected Firestore user profile was not found.");
  }

  const transactions = transactionSnapshot.docs.map((item) => ({
    ...item.data(),
    id: item.id,
  })) as AdminTransaction[];
  transactions.sort(
    (a, b) =>
      (b.createdAt?.toMillis() ?? 0) - (a.createdAt?.toMillis() ?? 0),
  );

  return {
    uid,
    profile: profileSnapshot.data(),
    accounts: accountSnapshot.docs.map((item) => ({
      ...item.data(),
      id: item.id,
    })) as AdminAccount[],
    cards: cardSnapshot.docs.map((item) => ({
      ...item.data(),
      id: item.id,
    })) as AdminCard[],
    transactions,
  } satisfies AdminUserDetails;
}

function parseImportRows(value: unknown): Omit<ImportRow, "transactionId">[] {
  if (!Array.isArray(value) || value.length === 0 || value.length > 200) {
    throw new Error("Provide an array containing between 1 and 200 transactions.");
  }

  return value.map((item, index) => {
    if (!item || typeof item !== "object" || Array.isArray(item)) {
      throw new Error(`Transaction ${index + 1} must be an object.`);
    }

    const row = item as Record<string, unknown>;
    if (
      typeof row.accountId !== "string" ||
      !row.accountId.trim() ||
      (row.type !== "credit" && row.type !== "debit") ||
      typeof row.description !== "string" ||
      !row.description.trim() ||
      row.description.length > 500 ||
      typeof row.amount !== "number" ||
      !Number.isFinite(row.amount) ||
      row.amount <= 0 ||
      row.amount > 1_000_000_000 ||
      Math.round(row.amount * 100) / 100 !== row.amount
    ) {
      throw new Error(`Transaction ${index + 1} has invalid required fields.`);
    }

    let createdAt: Date | undefined;
    if (row.createdAt !== undefined) {
      if (typeof row.createdAt !== "string") {
        throw new Error(`Transaction ${index + 1} createdAt must be an ISO date.`);
      }
      createdAt = new Date(row.createdAt);
      if (Number.isNaN(createdAt.getTime())) {
        throw new Error(`Transaction ${index + 1} has an invalid createdAt date.`);
      }
    }

    if (
      row.reference !== undefined &&
      (typeof row.reference !== "string" || row.reference.length > 200)
    ) {
      throw new Error(`Transaction ${index + 1} has an invalid reference.`);
    }

    return {
      accountId: row.accountId.trim(),
      type: row.type,
      description: row.description.trim(),
      amount: row.amount,
      ...(typeof row.reference === "string"
        ? { reference: row.reference.trim() }
        : {}),
      ...(createdAt ? { createdAt } : {}),
    };
  });
}

export default function AdminPage() {
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [users, setUsers] = useState<AdminUserSummary[]>([]);
  const [selected, setSelected] = useState<AdminUserDetails | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [listLoading, setListLoading] = useState(false);
  const [detailLoading, setDetailLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [balanceAccountId, setBalanceAccountId] = useState<string | null>(null);
  const [balanceDraft, setBalanceDraft] = useState("");
  const [balanceReason, setBalanceReason] = useState("");
  const [bulkJson, setBulkJson] = useState("[]");
  const [bulkImportId, setBulkImportId] = useState("");

  const loadUsers = useCallback(async (firestore: Firestore) => {
    setListLoading(true);
    setError("");
    try {
      setUsers(await fetchAdminUsers(firestore));
    } catch (loadError) {
      setError(errorMessage(loadError, "Could not load users from Firestore."));
    } finally {
      setListLoading(false);
    }
  }, []);

  const loadUserDetails = useCallback(async (firestore: Firestore, uid: string) => {
    setDetailLoading(true);
    setError("");
    try {
      setSelected(await fetchAdminUserDetails(firestore, uid));
    } catch (loadError) {
      setSelected(null);
      setError(errorMessage(loadError, "Could not load user details."));
    } finally {
      setDetailLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!auth || !db) {
      setError("Firebase is not configured.");
      setAuthLoading(false);
      return;
    }

    const firebaseAuth = auth;
    const firestore = db;
    return onAuthStateChanged(firebaseAuth, (user) => {
      setAuthLoading(false);
      setCurrentUser(user?.uid === ADMIN_UID ? user : null);
      if (user && user.uid !== ADMIN_UID) {
        setError("This Firebase account is not authorized to access administration.");
        void signOut(firebaseAuth).catch((signOutError) => {
          setError(errorMessage(signOutError, "Could not sign out this Firebase account."));
        });
        setUsers([]);
        setSelected(null);
        return;
      }
      if (user) {
        setError("");
        void loadUsers(firestore);
      } else {
        setUsers([]);
        setSelected(null);
      }
    });
  }, [loadUsers]);

  async function signIn(event: FormEvent) {
    event.preventDefault();
    if (!auth) {
      setError("Firebase Authentication is not configured.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      await setPersistence(auth, browserLocalPersistence);
      await signInWithEmailAndPassword(auth, email.trim(), password);
      setPassword("");
    } catch (signInError) {
      setError(errorMessage(signInError, "Could not sign in with Firebase."));
    } finally {
      setBusy(false);
    }
  }

  async function saveBalance(event: FormEvent, account: AdminAccount) {
    event.preventDefault();
    if (!db || !selected || !auth?.currentUser) return;
    const newBalance = Number(balanceDraft);
    const reason = balanceReason.trim();
    if (
      !Number.isFinite(newBalance) ||
      newBalance < 0 ||
      newBalance > 1_000_000_000 ||
      Math.round(newBalance * 100) / 100 !== newBalance
    ) {
      setError("Enter a non-negative balance with no more than two decimal places.");
      return;
    }
    if (reason.length < 3 || reason.length > 500) {
      setError("Enter an audit reason between 3 and 500 characters.");
      return;
    }
    if (newBalance === account.balance) {
      setBalanceAccountId(null);
      setNotice("The account already has that balance; no change was made.");
      return;
    }

    const firestore = db;
    const actorUid = auth.currentUser.uid;
    const accountRef = doc(firestore, "accounts", account.id);
    const auditRef = doc(collection(firestore, "adminAuditLogs"));
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await runTransaction(firestore, async (transaction) => {
        const accountSnapshot = await transaction.get(accountRef);
        if (!accountSnapshot.exists() || accountSnapshot.data().ownerId !== selected.uid) {
          throw new Error("The account could not be verified for this user.");
        }
        const previousBalance = accountSnapshot.data().balance;
        if (typeof previousBalance !== "number" || !Number.isFinite(previousBalance)) {
          throw new Error("The account has an invalid stored balance.");
        }
        transaction.update(accountRef, {
          balance: newBalance,
          updatedAt: serverTimestamp(),
        });
        transaction.set(auditRef, {
          adminUid: actorUid,
          action: "balance_updated",
          userUid: selected.uid,
          accountId: account.id,
          previousBalance,
          newBalance,
          reason,
          createdAt: serverTimestamp(),
        });
      });
      setBalanceAccountId(null);
      setBalanceReason("");
      setNotice(`Balance updated for ${account.name}; the change was audited.`);
      await Promise.all([
        loadUserDetails(firestore, selected.uid),
        loadUsers(firestore),
      ]);
    } catch (saveError) {
      setError(errorMessage(saveError, "Could not update the balance."));
    } finally {
      setBusy(false);
    }
  }

  async function importTransactions(event: FormEvent) {
    event.preventDefault();
    if (!db || !auth?.currentUser) return;
    setBusy(true);
    setError("");
    setNotice("");

    try {
      const parsedRows = parseImportRows(JSON.parse(bulkJson) as unknown);
      const importId = bulkImportId.trim() || createRandomId();
      setBulkImportId(importId);
      const firestore = db;
      const actorUid = auth.currentUser.uid;
      const rows: ImportRow[] = parsedRows.map((row) => ({
        ...row,
        transactionId: createRandomId(),
      }));
      const accountIds = [...new Set(rows.map((row) => row.accountId))];
      const accountRefs = accountIds.map((id) => doc(firestore, "accounts", id));
      const transactionRefs = rows.map((row) =>
        doc(firestore, "transactions", row.transactionId),
      );
      const importRef = doc(firestore, "adminImports", importId);

      const result = await runTransaction(firestore, async (transaction) => {
        const [importSnapshot, ...accountSnapshots] = await Promise.all([
          transaction.get(importRef),
          ...accountRefs.map((ref) => transaction.get(ref)),
        ]);
        if (importSnapshot.exists()) {
          throw new Error("This import ID has already been processed.");
        }

        const transactionSnapshots = await Promise.all(
          transactionRefs.map((ref) => transaction.get(ref)),
        );
        if (transactionSnapshots.some((snapshot) => snapshot.exists())) {
          throw new Error("A generated transaction ID already exists. Retry the import.");
        }

        const accounts = new Map<
          string,
          { ownerId: string; currency: string; balanceCents: number }
        >();
        accountSnapshots.forEach((snapshot, index) => {
          if (!snapshot.exists()) {
            throw new Error(`Account ${accountIds[index]} was not found.`);
          }
          const value = snapshot.data();
          if (
            typeof value.ownerId !== "string" ||
            typeof value.currency !== "string" ||
            !value.currency ||
            typeof value.balance !== "number" ||
            !Number.isFinite(value.balance) ||
            value.balance < 0 ||
            value.balance > 1_000_000_000 ||
            Math.round(value.balance * 100) / 100 !== value.balance
          ) {
            throw new Error(`Account ${accountIds[index]} has invalid stored data.`);
          }
          accounts.set(accountIds[index], {
            ownerId: value.ownerId,
            currency: value.currency,
            balanceCents: Math.round(value.balance * 100),
          });
        });

        const nextBalances = new Map(
          [...accounts].map(([id, account]) => [id, account.balanceCents]),
        );
        rows.forEach((row, index) => {
          const account = accounts.get(row.accountId);
          if (!account) throw new Error(`Transaction ${index + 1} has an invalid account.`);
          const delta =
            Math.round(row.amount * 100) * (row.type === "credit" ? 1 : -1);
          const nextBalance = (nextBalances.get(row.accountId) ?? 0) + delta;
          if (nextBalance < 0) {
            throw new Error(
              `Transaction ${index + 1} would make account ${row.accountId} negative.`,
            );
          }
          if (nextBalance > 100_000_000_000) {
            throw new Error(
              `Transaction ${index + 1} would exceed the account balance limit.`,
            );
          }
          nextBalances.set(row.accountId, nextBalance);
        });

        const balanceChanges = [...nextBalances].map(([accountId, cents]) => {
          const account = accounts.get(accountId);
          if (!account) throw new Error(`Account ${accountId} was not found.`);
          return {
            accountId,
            ownerId: account.ownerId,
            previousBalance: account.balanceCents / 100,
            newBalance: cents / 100,
          };
        });

        for (const change of balanceChanges) {
          transaction.update(doc(firestore, "accounts", change.accountId), {
            balance: change.newBalance,
            updatedAt: serverTimestamp(),
          });
        }
        rows.forEach((row, index) => {
          const account = accounts.get(row.accountId);
          if (!account) throw new Error(`Account ${row.accountId} was not found.`);
          transaction.set(transactionRefs[index], {
            ownerId: account.ownerId,
            accountId: row.accountId,
            type: row.type,
            description: row.description,
            amount: row.amount,
            currency: account.currency,
            reference: row.reference || row.transactionId,
            status: "Completed",
            createdAt: row.createdAt
              ? Timestamp.fromDate(row.createdAt)
              : serverTimestamp(),
          });
        });
        transaction.set(importRef, {
          adminUid: actorUid,
          transactionCount: rows.length,
          transactionIds: rows.map((row) => row.transactionId),
          balanceChanges,
          createdAt: serverTimestamp(),
        });
        return { transactionCount: rows.length, balanceChanges };
      });

      setNotice(
        `Imported ${result.transactionCount} transactions and updated ${result.balanceChanges.length} account balances.`,
      );
      setBulkImportId(createRandomId());
      if (selected) await loadUserDetails(firestore, selected.uid);
      await loadUsers(firestore);
    } catch (importError) {
      setError(errorMessage(importError, "Could not import transactions."));
    } finally {
      setBusy(false);
    }
  }

  async function signOutAdmin() {
    if (auth) await signOut(auth);
  }

  if (authLoading) {
    return <div className="portal-loading">Checking Firebase sign-in…</div>;
  }

  if (!currentUser) {
    return (
      <main className="admin-login-page">
        <form className="admin-login-card" onSubmit={signIn}>
          <div className="brand-mark">N</div>
          <p className="admin-login-kicker">TRUST MARK CREDIT UNION</p>
          <h1>Administrator sign in</h1>
          <p>Sign in with the allowlisted Firebase Authentication account.</p>
          {error && <div className="status-alert">{error}</div>}
          <label>
            Email
            <input
              type="email"
              autoComplete="username"
              required
              value={email}
              onChange={(event) => setEmail(event.target.value)}
            />
          </label>
          <label>
            Password
            <input
              type="password"
              autoComplete="current-password"
              required
              value={password}
              onChange={(event) => setPassword(event.target.value)}
            />
          </label>
          <button className="bank-button" disabled={busy}>
            {busy ? "Signing in…" : "Sign in"}
          </button>
        </form>
      </main>
    );
  }

  return (
    <div className="portal-layout">
      <main className="portal-main admin-full-main">
        <header className="portal-topbar">
          <div>
            <small>FIREBASE AUTHENTICATED ADMIN</small>
            <strong>Administration</strong>
          </div>
          <div className="portal-user">
            <span className="portal-avatar">{(currentUser.email || "A").slice(0, 1).toUpperCase()}</span>
            <span>{currentUser.email}</span>
            <button type="button" onClick={() => void signOutAdmin()}>
              Sign out
            </button>
          </div>
        </header>
        <div className="portal-content">
          <div className="portal-page-heading">
            <div>
              <h1>Administration</h1>
              <p>Review Firebase user data and perform audited account operations.</p>
            </div>
            <span className="account-pill">RESTRICTED ACCESS</span>
          </div>
          {error && <div className="status-alert">{error}</div>}
          {notice && <div className="admin-notice">{notice}</div>}
          <div className="admin-layout">
            <section className="portal-card admin-users">
              <CardTitle
                title="Users"
                subtitle="Select a Firestore user profile to review its accounts and activity."
              />
              {listLoading && <p className="empty-state">Loading users…</p>}
              {!listLoading && users.length === 0 && (
                <p className="empty-state">No user profiles were found.</p>
              )}
              <div className="admin-user-list">
                {users.map((user) => (
                  <button
                    type="button"
                    key={user.uid}
                    className={`admin-user-option ${selected?.uid === user.uid ? "selected" : ""}`}
                    onClick={() => db && void loadUserDetails(db, user.uid)}
                  >
                    <b>{user.fullName || "Unnamed user"}</b>
                    <span>{user.email || "No email"}</span>
                    <small>{user.uid}</small>
                  </button>
                ))}
              </div>
            </section>

            <div className="admin-details">
              {detailLoading && (
                <section className="portal-card">
                  <p className="empty-state">Loading user details…</p>
                </section>
              )}
              {selected && !detailLoading && (
                <>
                  <section className="portal-card">
                    <CardTitle
                      title={
                        typeof selected.profile.fullName === "string" &&
                        selected.profile.fullName
                          ? selected.profile.fullName
                          : typeof selected.profile.email === "string"
                            ? selected.profile.email
                            : "User profile"
                      }
                      subtitle={`Firebase Auth UID · ${selected.uid}`}
                    />
                    <dl className="admin-profile-grid">
                      {Object.entries(selected.profile).map(([field, value]) => (
                        <div key={field}>
                          <dt>{field.replace(/([A-Z])/g, " $1")}</dt>
                          <dd>{displayValue(value)}</dd>
                        </div>
                      ))}
                    </dl>
                  </section>

                  <section className="portal-card">
                    <CardTitle title="Accounts" subtitle="Balance changes require an audit reason." />
                    {selected.accounts.length === 0 ? (
                      <p className="empty-state">No accounts found.</p>
                    ) : (
                      <div className="portal-table-wrap">
                        <table className="portal-table">
                          <thead>
                            <tr>
                              <th>Account</th>
                              <th>ID</th>
                              <th>Status</th>
                              <th>Balance</th>
                              <th>Action</th>
                            </tr>
                          </thead>
                          <tbody>
                            {selected.accounts.map((account) => (
                              <tr key={account.id}>
                                <td>{account.name} · {account.accountType}</td>
                                <td><code>{account.id}</code></td>
                                <td><Status value={account.status} /></td>
                                <td>{formatMoney(account.balance, account.currency)}</td>
                                <td>
                                  <button
                                    type="button"
                                    className="admin-text-button"
                                    onClick={() => {
                                      setBalanceAccountId(account.id);
                                      setBalanceDraft(String(account.balance));
                                      setBalanceReason("");
                                    }}
                                  >
                                    Edit balance
                                  </button>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                    {balanceAccountId && (
                      <form
                        className="admin-balance-form"
                        onSubmit={(event) => {
                          const account = selected.accounts.find(
                            (item) => item.id === balanceAccountId,
                          );
                          if (account) void saveBalance(event, account);
                        }}
                      >
                        <label>
                          New balance
                          <input
                            type="number"
                            min="0"
                            step="0.01"
                            required
                            value={balanceDraft}
                            onChange={(event) => setBalanceDraft(event.target.value)}
                          />
                        </label>
                        <label>
                          Audit reason
                          <input
                            required
                            minLength={3}
                            maxLength={500}
                            value={balanceReason}
                            onChange={(event) => setBalanceReason(event.target.value)}
                            placeholder="Explain why this balance is being changed"
                          />
                        </label>
                        <button className="bank-button" disabled={busy}>
                          {busy ? "Saving…" : "Save audited balance"}
                        </button>
                        <button
                          type="button"
                          className="bank-button secondary"
                          onClick={() => setBalanceAccountId(null)}
                        >
                          Cancel
                        </button>
                      </form>
                    )}
                  </section>

                  <section className="portal-card">
                    <CardTitle title="Cards" />
                    {selected.cards.length === 0 ? (
                      <p className="empty-state">No cards found.</p>
                    ) : (
                      <div className="portal-table-wrap">
                        <table className="portal-table">
                          <thead>
                            <tr><th>Cardholder</th><th>Last four</th><th>Status</th><th>Card ID</th></tr>
                          </thead>
                          <tbody>
                            {selected.cards.map((card) => (
                              <tr key={card.id}>
                                <td>{card.cardholderName}</td>
                                <td>•••• {card.last4}</td>
                                <td><Status value={card.status} /></td>
                                <td><code>{card.id}</code></td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </section>

                  <section className="portal-card">
                    <CardTitle title="Transactions" subtitle="Transactions currently stored for this user." />
                    {selected.transactions.length === 0 ? (
                      <p className="empty-state">No transactions found.</p>
                    ) : (
                      <div className="portal-table-wrap">
                        <table className="portal-table">
                          <thead>
                            <tr><th>Date</th><th>Description</th><th>Type</th><th>Amount</th><th>Reference</th><th>Status</th></tr>
                          </thead>
                          <tbody>
                            {selected.transactions.map((transaction) => (
                              <tr key={transaction.id}>
                                <td>{formatDateTime(transaction.createdAt)}</td>
                                <td>{transaction.description}</td>
                                <td>{transaction.type}</td>
                                <td>{formatMoney(transaction.amount, transaction.currency)}</td>
                                <td><code>{transaction.reference}</code></td>
                                <td>{transaction.status}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </section>
                </>
              )}
            </div>
          </div>

          <section className="portal-card admin-import">
            <CardTitle
              title="Bulk transaction import"
              subtitle="Transaction records and account balances are updated atomically."
            />
            <p className="admin-warning">
              Import only transactions not already reflected in balances. Each import ID is processed once.
            </p>
            <form onSubmit={importTransactions}>
              <label htmlFor="bulk-transactions">Transaction JSON array</label>
              <p>
                Each item requires <code>accountId</code>, <code>type</code> (
                <code>credit</code> or <code>debit</code>), <code>description</code>,
                and a positive <code>amount</code>. Optional fields:{" "}
                <code>reference</code> and ISO-date <code>createdAt</code>.
              </p>
              <textarea
                id="bulk-transactions"
                spellCheck={false}
                value={bulkJson}
                onChange={(event) => setBulkJson(event.target.value)}
                rows={12}
              />
              <button className="bank-button" disabled={busy}>
                {busy ? "Importing…" : "Validate and import"}
              </button>
            </form>
          </section>
        </div>
      </main>
    </div>
  );
}
