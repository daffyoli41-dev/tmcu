"use client";
import { useEffect, useState } from "react";
import {
  onAuthStateChanged,
  getIdTokenResult,
  signOut,
  User,
} from "firebase/auth";
import { auth } from "@/lib/firebase/client";
import { ADMIN_UID } from "@/lib/firebase/admin-access";
import { useRouter, usePathname } from "next/navigation";
import {
  Home,
  Wallet,
  ArrowLeftRight,
  Receipt,
  CreditCard,
  FileText,
  Settings,
  Shield,
  LogOut,
  Menu,
  X,
} from "lucide-react";
const links = [
  { href: "/banking/dashboard", label: "Overview", icon: Home },
  { href: "/banking/accounts", label: "Accounts", icon: Wallet },
  { href: "/banking/transactions", label: "Transactions", icon: Receipt },
  { href: "/banking/transfers", label: "Transfers", icon: ArrowLeftRight },
  { href: "/banking/cards", label: "Cards", icon: CreditCard },
  { href: "/banking/statements", label: "Statements", icon: FileText },
  { href: "/banking/settings", label: "Profile & security", icon: Settings },
];
export default function PortalShell({
  children,
  title,
  description,
}: {
  children: React.ReactNode;
  title: string;
  description?: string;
}) {
  const [user, setUser] = useState<User | null>(null),
    [loading, setLoading] = useState(true),
    [mobile, setMobile] = useState(false),
    [isAdmin, setIsAdmin] = useState(false);
  const router = useRouter(),
    path = usePathname();
  useEffect(() => {
    if (!auth) {
      setLoading(false);
      return;
    }
    return onAuthStateChanged(auth, async (u) => {
      if (!u) {
        router.replace("/login");
        return;
      }
      try {
        const token = await getIdTokenResult(u, true);
        if (token.claims.otpVerified !== true) {
          router.replace("/login");
          return;
        }
        setIsAdmin(u.uid === ADMIN_UID);
        setUser(u);
        setLoading(false);
      } catch {
        router.replace("/login");
      }
    });
  }, [router]);
  const visibleLinks = isAdmin
    ? [...links, { href: "/admin", label: "Administration", icon: Shield }]
    : links;
  if (loading)
    return <div className="portal-loading">Checking secure access…</div>;
  if (!user)
    return <div className="portal-loading">Redirecting to sign in…</div>;
  return (
    <div className="portal-layout">
      <aside
        className={`portal-sidebar ${mobile ? "portal-sidebar-open" : ""}`}
      >
        <div className="portal-brand">
          <span className="brand-mark">TM</span>
          <span>
            TRUST MARK<small>CREDIT UNION</small>
          </span>
          <button
            className="portal-close"
            onClick={() => setMobile(false)}
            aria-label="Close navigation"
          >
            <X size={18} />
          </button>
        </div>
        <div className="portal-nav-label">YOUR BANKING</div>
        <nav>
          {visibleLinks.map(({ href, label, icon: Icon }) => (
            <a
              key={href}
              href={href}
              className={path === href ? "portal-link active" : "portal-link"}
            >
              <Icon size={18} />
              {label}
            </a>
          ))}
        </nav>
        <div className="portal-sidebar-bottom">
          <Shield size={18} />
          <span>
            Trust Mark Credit Union online banking
          </span>
        </div>
      </aside>
      <main className="portal-main">
        <header className="portal-topbar">
          <button
            className="portal-menu"
            onClick={() => setMobile(!mobile)}
            aria-label="Toggle navigation"
          >
            <Menu size={20} />
          </button>
          <div>
            <small>ONLINE BANKING</small>
            <strong>{title}</strong>
          </div>
          <div className="portal-user">
            <span className="portal-avatar">
              {(user.email || "U").slice(0, 1).toUpperCase()}
            </span>
            <span>{user.email}</span>
            <button
              onClick={async () => {
                if (auth) await signOut(auth);
                router.replace("/login");
              }}
              aria-label="Sign out"
            >
              <LogOut size={18} />
            </button>
          </div>
        </header>
        <div className="portal-content">
          <div className="portal-page-heading">
            <div>
              <h1>{title}</h1>
              {description && <p>{description}</p>}
            </div>
            <span className="account-pill">ACCOUNT OVERVIEW</span>
          </div>
          {children}
        </div>
      </main>
    </div>
  );
}
