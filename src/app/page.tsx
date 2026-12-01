"use client";
import { useEffect, useRef, useState, type MouseEvent } from "react";
import {
  ArrowRight,
  ShieldCheck,
  Smartphone,
  CreditCard,
  Landmark,
  Menu,
  Search,
  ChevronDown,
  CircleHelp,
  LockKeyhole,
  BriefcaseBusiness,
  TrendingUp,
  Wallet,
  PiggyBank,
  House,
  Car,
  Building2,
  Globe2,
  FileText,
  Users,
  Clock3,
  BadgeCheck,
  MapPin,
  X,
} from "lucide-react";
import { getIdTokenResult, onAuthStateChanged } from "firebase/auth";
import { useRouter } from "next/navigation";
import { auth } from "@/lib/firebase/client";

const navItems = [
  {
    label: "Accounts",
    icon: Landmark,
    intro: "Everyday banking built around your life.",
    groups: [
      {
        title: "Bank accounts",
        links: [
          "Checking accounts",
          "Savings accounts",
          "Certificates of deposit",
        ],
      },
      {
        title: "Explore",
        links: ["Compare accounts", "Account features", "Overdraft options"],
      },
    ],
  },
  {
    label: "Credit Cards",
    icon: CreditCard,
    intro: "Find a card that fits your spending and goals.",
    groups: [
      {
        title: "Our cards",
        links: ["Cash rewards cards", "Travel rewards cards", "Low-rate cards"],
      },
      {
        title: "Card resources",
        links: ["Compare cards", "Card benefits", "Credit education"],
      },
    ],
  },
  {
    label: "Loans",
    icon: Wallet,
    intro: "Financing options for the plans you have in mind.",
    groups: [
      {
        title: "Borrow",
        links: ["Personal loans", "Auto financing", "Home loans"],
      },
      {
        title: "Plan ahead",
        links: ["Loan calculators", "Rates & terms", "Payment options"],
      },
    ],
  },
  {
    label: "Investing",
    icon: TrendingUp,
    intro: "Build your plan for tomorrow, one decision at a time.",
    groups: [
      {
        title: "Invest",
        links: [
          "Investment accounts",
          "Retirement planning",
          "Managed investing",
        ],
      },
      {
        title: "Resources",
        links: ["Market insights", "Investment education", "Planning tools"],
      },
    ],
  },
  {
    label: "Business",
    icon: BriefcaseBusiness,
    intro: "Banking solutions to help businesses move forward.",
    groups: [
      {
        title: "Business banking",
        links: [
          "Business checking",
          "Business savings",
          "Business credit cards",
        ],
      },
      {
        title: "Business services",
        links: [
          "Payments & cash flow",
          "Merchant services",
          "Business lending",
        ],
      },
    ],
  },
];
const cards = [
  {
    title: "Checking accounts",
    desc: "Manage day-to-day money with account options and convenient access.",
    icon: Landmark,
  },
  {
    title: "Savings accounts",
    desc: "Put your goals within reach and make saving a consistent habit.",
    icon: PiggyBank,
  },
  {
    title: "Credit cards",
    desc: "Compare features and find a card for the way you spend.",
    icon: CreditCard,
  },
  {
    title: "Home & auto loans",
    desc: "Explore financing and resources for important purchases.",
    icon: House,
  },
  {
    title: "Investing",
    desc: "Make a plan for the future with guidance and investing tools.",
    icon: TrendingUp,
  },
  {
    title: "Business banking",
    desc: "Cash flow, payments and banking for growing businesses.",
    icon: Building2,
  },
];
export default function Home() {
  const [activeMenu, setActiveMenu] = useState<string | null>(null);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [mobileSub, setMobileSub] = useState<string | null>(null);
  const [showBranchNotice, setShowBranchNotice] = useState(false);
  const accountTriggerRef = useRef<HTMLButtonElement | null>(null);
  const closeNoticeRef = useRef<HTMLButtonElement | null>(null);
  const router = useRouter();
  useEffect(() => {
    if (!auth) return;
    const firebaseAuth = auth;
    return onAuthStateChanged(firebaseAuth, async (user) => {
      if (!user) return;
      try {
        const token = await getIdTokenResult(user, true);
        if (token.claims.otpVerified === true)
          router.replace("/banking/dashboard");
      } catch (error) {
        console.error("Could not restore the Firebase sign-in session.", error);
      }
    });
  }, [router]);
  const openBranchNotice = (event: MouseEvent<HTMLButtonElement>) => {
    accountTriggerRef.current = event.currentTarget;
    setShowBranchNotice(true);
    setMobileOpen(false);
  };
  const closeBranchNotice = () => {
    setShowBranchNotice(false);
    accountTriggerRef.current?.focus();
  };
  useEffect(() => {
    if (!showBranchNotice) return;
    closeNoticeRef.current?.focus();
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setShowBranchNotice(false);
        accountTriggerRef.current?.focus();
      }
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [showBranchNotice]);
  const active = navItems.find((n) => n.label === activeMenu);
  return (
    <main onMouseLeave={() => setActiveMenu(null)}>
      <div className="utility">
        <div className="wrap utility-inner">
          <div>
            Personal <span className="utility-muted">|</span> Small Business{" "}
            <span className="utility-muted">|</span> Commercial{" "}
            <span className="utility-muted">|</span> Wealth
          </div>
          <div className="utility-links">
            <a href="#help">Help &amp; support</a>
            <a href="#locations">Locations</a>
            <a href="#security">Security center</a>
          </div>
        </div>
      </div>
      <header className="header">
        <div className="wrap header-inner">
          <a
            className="brand"
            href="/"
            aria-label="Trust Mark Credit Union home"
          >
            <span className="brand-mark">TM</span>
            <span>
              TRUST MARK <small>CREDIT UNION</small>
            </span>
          </a>
          <nav className="desktop-nav" aria-label="Main navigation">
            {navItems.map((n) => (
              <button
                key={n.label}
                className={`nav-item ${activeMenu === n.label ? "nav-active" : ""}`}
                aria-expanded={activeMenu === n.label}
                onClick={() =>
                  setActiveMenu(activeMenu === n.label ? null : n.label)
                }
                onMouseEnter={() => setActiveMenu(n.label)}
              >
                {n.label}
                <ChevronDown size={14} />
              </button>
            ))}
          </nav>
          <div className="header-actions">
            <button className="search-button" aria-label="Search">
              <Search size={19} />
            </button>
            <a href="/login" className="signin">
              Sign in
            </a>
            <button className="open-account" onClick={openBranchNotice}>
              Open an account
            </button>
          </div>
          <button
            className="mobile-menu"
            onClick={() => {
              setMobileOpen(!mobileOpen);
              setActiveMenu(null);
            }}
            aria-label="Toggle menu"
          >
            <Menu />
          </button>
        </div>
        {active && (
          <div
            className="mega-menu"
            onMouseEnter={() => setActiveMenu(active.label)}
          >
            <div className="wrap mega-inner">
              <div className="mega-intro">
                <div className="mega-icon">
                  <active.icon size={25} />
                </div>
                <h3>{active.label}</h3>
                <p>{active.intro}</p>
                <a href="#products" className="mega-all">
                  Explore {active.label.toLowerCase()} <ArrowRight size={15} />
                </a>
              </div>
              {active.groups.map((group) => (
                <div className="mega-group" key={group.title}>
                  <h4>{group.title}</h4>
                  {group.links.map((link) => (
                    <a key={link} href="#products">
                      {link}
                      <ArrowRight size={13} />
                    </a>
                  ))}
                </div>
              ))}
              <div className="mega-aside">
                <b>Online banking</b>
                <p>Manage your finances with secure access to your account.</p>
                <a href="/login">
                  Sign in <ArrowRight size={14} />
                </a>
              </div>
            </div>
          </div>
        )}
        {mobileOpen && (
          <div className="mobile-nav">
            {navItems.map((n) => (
              <div key={n.label} className="mobile-nav-group">
                <button
                  onClick={() =>
                    setMobileSub(mobileSub === n.label ? null : n.label)
                  }
                >
                  {n.label}
                  <ChevronDown size={16} />
                </button>
                {mobileSub === n.label && (
                  <div className="mobile-subnav">
                    {n.groups
                      .flatMap((g) => g.links)
                      .map((l) => (
                        <a key={l} href="#products">
                          {l}
                        </a>
                      ))}
                  </div>
                )}
              </div>
            ))}
            <a className="mobile-signin" href="/login">
              Sign in
            </a>
            <button className="mobile-signin" onClick={openBranchNotice}>
              Open an account
            </button>
          </div>
        )}
      </header>
      {showBranchNotice && (
        <div
          className="branch-notice-backdrop"
          onClick={(event) => {
            if (event.target === event.currentTarget) closeBranchNotice();
          }}
        >
          <section
            className="branch-notice"
            role="dialog"
            aria-modal="true"
            aria-labelledby="branch-notice-title"
          >
            <button
              ref={closeNoticeRef}
              className="branch-notice-close"
              onClick={closeBranchNotice}
              aria-label="Close dialog"
            >
              <X size={20} />
            </button>
            <div className="branch-notice-icon">
              <MapPin size={25} />
            </div>
            <p className="eyebrow">OPEN AN ACCOUNT</p>
            <h2 id="branch-notice-title">Visit your nearest branch</h2>
            <p>
              To create an account, please visit a Trust Mark Credit Union
              branch. Our team will help you complete the process in person.
            </p>
            <a
              className="button-primary"
              href="https://www.google.com/maps/search/?api=1&query=bank+branch+near+me"
              target="_blank"
              rel="noreferrer"
            >
              Find a branch near you <ArrowRight size={16} />
            </a>
            <button
              className="branch-notice-dismiss"
              onClick={closeBranchNotice}
            >
              Maybe later
            </button>
          </section>
        </div>
      )}
      <section className="hero">
        <div className="hero-image" aria-hidden="true" />
        <div className="wrap hero-content">
          <div className="hero-copy">
            <p className="eyebrow">BANKING FOR WHAT’S NEXT</p>
            <h1>
              Make more of
              <br />
              what matters.
            </h1>
            <p className="hero-text">
              Thoughtful banking solutions, convenient digital tools and support
              to help you move confidently through every stage of life.
            </p>
            <div className="hero-buttons">
              <a className="button-primary" href="#products">
                Explore banking <ArrowRight size={17} />
              </a>
              <a className="button-outline" href="/login">
                Sign in to online banking
              </a>
            </div>
          </div>
        </div>
      </section>
      <div className="security-strip">
        <div className="wrap security-inner">
          <ShieldCheck size={22} />
          <span>
            Bank with confidence. Explore our{" "}
            <a href="#security">security center</a> and learn how to help
            protect your information.
          </span>
          <ArrowRight size={16} />
        </div>
      </div>
      <section className="section wrap" id="products">
        <div className="section-heading">
          <div>
            <p className="eyebrow">BANKING &amp; FINANCIAL SERVICES</p>
            <h2>Find the banking solution that fits</h2>
            <p className="section-desc">
              Explore everyday accounts, lending, investing and services for
              your business.
            </p>
          </div>
          <a className="text-link" href="/register">
            Explore all products <ArrowRight size={16} />
          </a>
        </div>
        <div className="product-grid expanded-products">
          {cards.map(({ title, desc, icon: Icon }) => (
            <article className="product-card" key={title}>
              <div className="product-icon">
                <Icon size={25} />
              </div>
              <h3>{title}</h3>
              <p>{desc}</p>
              <a href="/login">
                Learn more <ArrowRight size={15} />
              </a>
            </article>
          ))}
        </div>
      </section>
      <section className="content-columns wrap">
        <div className="content-feature">
          <div className="content-feature-copy">
            <p className="eyebrow">YOUR FINANCIAL LIFE, CONNECTED</p>
            <h2>Banking designed around your day.</h2>
            <p>
              See balances, review transactions, make payments and stay up to
              date from one secure place.
            </p>
            <a className="text-link" href="/login">
              Explore digital banking <ArrowRight size={15} />
            </a>
          </div>
          <div className="feature-stat">
            <div className="stat-circle">
              <Smartphone size={36} />
            </div>
            <h3>Online &amp; mobile access</h3>
            <p>Helpful account tools whenever you need them.</p>
          </div>
        </div>
        <div className="side-stories">
          <article>
            <span>
              <BadgeCheck size={19} />
            </span>
            <div>
              <h3>Security that keeps pace</h3>
              <p>
                Learn about sign-in verification, alerts and ways to help
                protect your information.
              </p>
              <a href="#security">
                Explore security <ArrowRight size={14} />
              </a>
            </div>
          </article>
          <article>
            <span>
              <Clock3 size={19} />
            </span>
            <div>
              <h3>Support when you need it</h3>
              <p>
                Get help with common questions and find the right resources.
              </p>
              <a href="#help">
                Visit help center <ArrowRight size={14} />
              </a>
            </div>
          </article>
          <article>
            <span>
              <Globe2 size={19} />
            </span>
            <div>
              <h3>Financial education</h3>
              <p>
                Build your confidence with practical guides for money decisions.
              </p>
              <a href="#resources">
                Explore resources <ArrowRight size={14} />
              </a>
            </div>
          </article>
        </div>
      </section>
      <section className="feature-band">
        <div className="wrap feature-content">
          <div className="feature-copy">
            <p className="eyebrow">DIGITAL BANKING</p>
            <h2>Your bank, wherever the day takes you.</h2>
            <p>
              Stay connected to your accounts, move money, review activity and
              manage your financial life — from one secure place.
            </p>
            <a className="button-primary" href="/login">
              Discover online banking <ArrowRight size={16} />
            </a>
          </div>
          <div className="feature-art">
            <div className="device">
              <div className="device-top">
                TRUST MARK <span>•••</span>
              </div>
              <p className="device-label">ONLINE BANKING</p>
              <h3>Banking, made simple.</h3>
              <div className="device-bottom">
                <div>
                  <i /> Account activity
                </div>
                <b>View securely</b>
              </div>
              <div className="device-bottom">
                <div>
                  <i className="green" /> Card controls
                </div>
                <b>Manage online</b>
              </div>
            </div>
          </div>
        </div>
      </section>
      <section className="section wrap" id="resources">
        <div className="section-heading">
          <div>
            <p className="eyebrow">PLAN WITH PURPOSE</p>
            <h2>Resources for your next step</h2>
          </div>
        </div>
        <div className="milestone-grid">
          <article>
            <span className="milestone-number">01</span>
            <h3>Save with purpose</h3>
            <p>
              Make room for goals with savings options and helpful planning
              tools.
            </p>
            <a href="#products">
              Explore saving <ArrowRight size={15} />
            </a>
          </article>
          <article>
            <span className="milestone-number">02</span>
            <h3>Borrow thoughtfully</h3>
            <p>
              Explore financing options with clear information for confident
              decisions.
            </p>
            <a href="#products">
              Explore lending <ArrowRight size={15} />
            </a>
          </article>
          <article>
            <span className="milestone-number">03</span>
            <h3>Stay in control</h3>
            <p>
              Manage account activity, alerts and security preferences in your
              portal.
            </p>
            <a href="/login">
              Manage your account <ArrowRight size={15} />
            </a>
          </article>
        </div>
      </section>
      <section className="security-section" id="security">
        <div className="wrap security-grid">
          <div>
            <p className="eyebrow">SECURITY COMES FIRST</p>
            <h2>
              Confidence is built
              <br />
              into every interaction.
            </h2>
            <p>
              Explore practical ways to protect your account and recognize
              suspicious activity.
            </p>
            <a className="text-link" href="#help">
              Visit security center <ArrowRight size={16} />
            </a>
          </div>
          <div className="security-list">
            <div>
              <LockKeyhole />
              <span>
                <b>Protect your information</b>
                <small>
                  Explore privacy and account protection essentials.
                </small>
              </span>
              <ArrowRight />
            </div>
            <div>
              <ShieldCheck />
              <span>
                <b>Recognize fraud</b>
                <small>Learn what to watch for and how to report it.</small>
              </span>
              <ArrowRight />
            </div>
            <div>
              <CircleHelp />
              <span>
                <b>We're here to help</b>
                <small>
                  Find answers and support for your banking questions.
                </small>
              </span>
              <ArrowRight />
            </div>
          </div>
        </div>
      </section>
      <footer className="footer" id="help">
        <div className="wrap">
          <div className="footer-top">
            <div className="brand brand-footer">
              <span className="brand-mark">TM</span>
              <span>
                TRUST MARK <small>CREDIT UNION</small>
              </span>
            </div>
            <p>Banking for what matters.</p>
          </div>
          <div className="footer-columns">
            <div>
              <b>Banking</b>
              <a href="#products">Checking &amp; savings</a>
              <a href="#products">Credit cards</a>
              <a href="#products">Loans</a>
              <a href="#products">Investing</a>
            </div>
            <div>
              <b>Business</b>
              <a href="#products">Business accounts</a>
              <a href="#products">Payments</a>
              <a href="#products">Merchant services</a>
            </div>
            <div>
              <b>Resources</b>
              <a href="#security">Security center</a>
              <a href="#help">Help &amp; support</a>
              <a href="#resources">Financial education</a>
            </div>
            <div>
              <b>Online banking</b>
              <a href="/login">Sign in</a>
              <a href="/login">Account access</a>
              <a href="/register">Enroll</a>
            </div>
          </div>
          <div className="footer-bottom">
            <span>
              © 2026 Trust Mark Credit Union. Online banking experience.
            </span>
            <div>
              <a href="#privacy">Privacy</a>
              <a href="#legal">Terms</a>
              <a href="#accessibility">Accessibility</a>
            </div>
          </div>
          
        </div>
      </footer>
    </main>
  );
}
