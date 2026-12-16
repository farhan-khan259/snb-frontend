import React, { useEffect, useMemo, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  getCountries,
  getCountryCallingCode,
  parsePhoneNumberFromString,
} from "libphonenumber-js/max";
import { translations, getInitialLanguage, latinDigits } from "./i18n.js";
import logo from "./images/logo.jpeg";
import "./style.css";

const api = (import.meta.env.VITE_API_URL || "").replace(/\/$/, "");
const empty = { fullName: "", iqama: "", salary: "", mobile: "", country: "SA" };
const appReference = /^FIN-[A-F0-9]{16}$/;
const annualProfitRate = 2.15;
const formatNumber = (value, lang) =>
  new Intl.NumberFormat(lang, { maximumFractionDigits: 0 }).format(value);
const isValidIqama = (value) => {
  if (!/^[12]\d{9}$/.test(value)) return false;
  const sum = [...value].reduce((total, digit, index) => {
    let number = Number(digit);
    if (index % 2 === 0) number = number * 2 > 9 ? number * 2 - 9 : number * 2;
    return total + number;
  }, 0);
  return sum % 10 === 0;
};

function Logo() {
  return (
    <a className="brand-logo-link" href="#top" aria-label="Back to top">
      <img className="brand-logo" src={logo} alt="" />
    </a>
  );
}

function App() {
  const [lang, setLang] = useState(getInitialLanguage),
    [data, setData] = useState(empty),
    [errors, setErrors] = useState({});
  const [pending, setPending] = useState(false),
    [error, setError] = useState(""),
    [reference, setReference] = useState(""),
    [copy, setCopy] = useState(""),
    [demo, setDemo] = useState(false);
  const [amount, setAmount] = useState(495000),
    [months, setMonths] = useState(60),
    [menuOpen, setMenuOpen] = useState(false);
  const t = translations[lang],
    dialog = useRef(null),
    submitButton = useRef(null),
    submitting = useRef(false),
    requestId = useRef(null);
  const countries = useMemo(() => {
    const names = new Intl.DisplayNames([lang], { type: "region" });
    return getCountries()
      .map((code) => ({
        code,
        name: names.of(code),
        prefix: "+" + getCountryCallingCode(code),
      }))
      .sort((a, b) =>
        a.code === "SA"
          ? -1
          : b.code === "SA"
            ? 1
            : a.name.localeCompare(b.name, lang),
      );
  }, [lang]);
  const monthly = Math.round(
    (amount + (((amount * annualProfitRate) / 100) * months) / 12) / months,
  );
  const totalPayable = Math.round(
    amount + (((amount * annualProfitRate) / 100) * months) / 12,
  );
  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === "ar" ? "rtl" : "ltr";
    document.title = t.pageTitle + " | " + t.brand;
    document.querySelector("meta[name=description]").content = t.intro;
    try {
      localStorage.setItem("finance-language", lang);
    } catch {}
  }, [lang, t]);
  useEffect(() => {
    const controller = new AbortController();
    fetch(api + "/api/health", { signal: controller.signal })
      .then((r) => (r.ok ? r.json() : null))
      .then((r) => setDemo(r?.mode === "demo"))
      .catch(() => {});
    return () => controller.abort();
  }, []);
  useEffect(() => {
    if (reference && !dialog.current.open) dialog.current.showModal();
  }, [reference]);
  function change(key, value) {
    requestId.current = null;
    setData((v) => ({ ...v, [key]: value }));
    setErrors((v) => ({ ...v, [key]: undefined }));
    setError("");
  }
  function closeDialog() {
    dialog.current?.close();
    setReference("");
    setCopy("");
    submitButton.current?.focus();
  }
  async function submit(e) {
    e.preventDefault();
    if (submitting.current) return;
    const next = {};
    const fullName = data.fullName.trim().replace(/\s+/gu, " ");
    const iqama = latinDigits(data.iqama).replace(/\s/g, "");
    const salaryText = latinDigits(data.salary)
      .replace(/[٬,\s]/g, "")
      .replace(/٫/g, ".");
    const basicSalary = Number(salaryText);
    if (
      fullName.length < 2 ||
      fullName.length > 100 ||
      !/^[\p{L}\p{M}][\p{L}\p{M}\s.'’\-]*$/u.test(fullName)
    )
      next.fullName = "nameError";
    if (!isValidIqama(iqama)) next.iqama = "iqamaError";
    if (
      !/^\d+(\.\d{1,2})?$/.test(salaryText) ||
      !Number.isFinite(basicSalary) ||
      basicSalary <= 0 ||
      basicSalary > 10000000
    )
      next.salary = "salaryError";
    const phone = parsePhoneNumberFromString(
      latinDigits(data.mobile),
      data.country,
    );
    if (
      !phone?.isValid() ||
      phone.country !== data.country ||
      !["MOBILE", "FIXED_LINE_OR_MOBILE"].includes(phone.getType())
    )
      next.mobile = "phoneError";
    setErrors(next);
    setError("");
    if (Object.keys(next).length) {
      document.getElementById(Object.keys(next)[0])?.focus();
      return;
    }
    submitting.current = true;
    setPending(true);
    try {
      requestId.current ??= crypto.randomUUID();
      const res = await fetch(api + "/api/applications", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName,
          iqama,
          basicSalary,
          mobile: phone.number,
          country: data.country,
          language: lang,
          requestId: requestId.current,
        }),
      });
      const result = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(res.status === 429 ? "rateError" : "genericError");
        return;
      }
      if (!appReference.test(result.reference)) {
        setError("genericError");
        return;
      }
      setReference(result.reference);
      setData(empty);
      requestId.current = null;
    } catch {
      setError("networkError");
    } finally {
      submitting.current = false;
      setPending(false);
    }
  }
  const fieldError = (key) =>
    errors[key] && (
      <span className="field-error" id={key + "-error"} role="alert">
        {t[errors[key]]}
      </span>
    );
  return (
    <div className="app-shell" id="top">
      <header className="header">
        <div className="container header-inner">
          <Logo />
          <button
            type="button"
            className="menu-toggle"
            aria-label={menuOpen ? t.closeMenu : t.openMenu}
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen((v) => !v)}
          >
            <span />
            <span />
            <span />
          </button>
          <nav
            className={menuOpen ? "site-nav is-open" : "site-nav"}
            aria-label={t.navigation}
          >
            <a href="#benefits" onClick={() => setMenuOpen(false)}>
              {t.navBenefits}
            </a>
            <a href="#calculator" onClick={() => setMenuOpen(false)}>
              {t.navCalculator}
            </a>
            <a href="#how-it-works" onClick={() => setMenuOpen(false)}>
              {t.navHow}
            </a>
            <a
              className="nav-cta"
              href="#inquiry"
              onClick={() => setMenuOpen(false)}
            >
              {t.navStart}
            </a>
          </nav>
          <button
            type="button"
            className="language"
            aria-label={t.ariaLanguage}
            onClick={() => setLang(lang === "en" ? "ar" : "en")}
          >
            <span aria-hidden="true">◎</span> {t.switch}
          </button>
        </div>
      </header>
      <main>
        <section className="hero-section">
          <div className="container hero-layout">
            <div className="hero-copy">
              <div className="eyebrow">
                <span className="eyebrow-dot" />
                {t.pageTitle}
              </div>
              <h1>{t.lead}</h1>
              <p>{t.intro}</p>
              <div className="hero-actions">
                <a className="primary hero-button" href="#calculator">
                  {t.calculateCta}
                  <span aria-hidden="true">{lang === "ar" ? "←" : "→"}</span>
                </a>
                <a className="text-link" href="#how-it-works">
                  {t.howCta}
                  <span aria-hidden="true">↓</span>
                </a>
              </div>
              <div className="hero-note">
                <span className="note-check" aria-hidden="true">
                  ✓
                </span>
                {t.heroNote}
              </div>
            </div>
            <div className="hero-art" aria-hidden="true">
              <div className="art-orbit orbit-one" />
              <div className="art-orbit orbit-two" />
              <div className="art-glow" />
              <div className="art-card">
                <span className="art-card-label">{t.artLabel}</span>
                <strong>{t.artAmount}</strong>
                <span className="art-card-divider" />
                <span className="art-card-bottom">
                  <i />
                  {t.artCaption}
                </span>
              </div>
              <div className="art-sparkle sparkle-one">✳</div>
              <div className="art-sparkle sparkle-two">✦</div>
              <div className="art-plant">
                <i />
                <i />
                <i />
                <b />
              </div>
            </div>
          </div>
        </section>
        <section className="benefits-section section-pad" id="benefits">
          <div className="container">
            <div className="section-heading">
              <span className="section-kicker">{t.benefitKicker}</span>
              <h2>{t.benefitTitle}</h2>
              <p>{t.benefitIntro}</p>
            </div>
            <div className="benefit-grid">
              {[t.benefit1, t.benefit2, t.benefit3].map((item, i) => (
                <article className="benefit-card" key={item.title}>
                  <div className="benefit-icon" aria-hidden="true">
                    {["%", "◷", "◇"][i]}
                  </div>
                  <h3>{item.title}</h3>
                  <p>{item.text}</p>
                </article>
              ))}
            </div>
          </div>
        </section>
        <section className="calculator-section section-pad" id="calculator">
          <div className="container calculator-layout">
            <div className="calculator-copy">
              <span className="section-kicker">{t.calculatorKicker}</span>
              <h2>{t.calculatorTitle}</h2>
              <p>{t.calculatorIntro}</p>
              <ul className="calculator-points">
                <li>
                  <span>✓</span>
                  {t.calculatorPoint1}
                </li>
                <li>
                  <span>✓</span>
                  {t.calculatorPoint2}
                </li>
                <li>
                  <span>✓</span>
                  {t.calculatorPoint3}
                </li>
              </ul>
            </div>
            <div className="calculator-card">
              <div className="calculator-card-heading">
                <div>
                  <span className="mini-kicker">{t.estimateLabel}</span>
                  <h3>{t.personalFinance}</h3>
                </div>
                <span className="calculator-symbol" aria-hidden="true">
                  ↗
                </span>
              </div>
              <div className="range-field">
                <div className="range-label">
                  <label htmlFor="amount">{t.financeAmount}</label>
                  <output htmlFor="amount">
                    {formatNumber(amount, lang)} <small>{t.sar}</small>
                  </output>
                </div>
                <input
                  id="amount"
                  className="range-control"
                  type="range"
                  min="10000"
                  max="1500000"
                  step="5000"
                  value={amount}
                  onChange={(e) => setAmount(Number(e.target.value))}
                  style={{
                    "--range-progress": `${((amount - 10000) / (1500000 - 10000)) * 100}%`,
                  }}
                />
                <div className="range-limits">
                  <span>
                    {formatNumber(10000, lang)} {t.sar}
                  </span>
                  <span>
                    {formatNumber(1500000, lang)} {t.sar}
                  </span>
                </div>
              </div>
              <div className="range-field tenure-field">
                <div className="range-label">
                  <label htmlFor="months">{t.repaymentTenure}</label>
                  <output htmlFor="months">
                    {formatNumber(months, lang)} <small>{t.months}</small>
                  </output>
                </div>
                <input
                  id="months"
                  className="range-control"
                  type="range"
                  min="6"
                  max="60"
                  step="1"
                  value={months}
                  onChange={(e) => setMonths(Number(e.target.value))}
                  style={{
                    "--range-progress": `${((months - 6) / (60 - 6)) * 100}%`,
                  }}
                />
                <div className="range-limits">
                  <span>
                    {formatNumber(6, lang)} {t.monthsShort}
                  </span>
                  <span>
                    {formatNumber(60, lang)} {t.monthsShort}
                  </span>
                </div>
              </div>
              <div className="estimate-result">
                <span className="estimate-label">{t.monthlyEstimate}</span>
                <strong>
                  {formatNumber(monthly, lang)} <small>{t.sar}</small>
                </strong>
                <div className="estimate-details">
                  <div>
                    <span>{t.annualProfit}</span>
                    <b>{annualProfitRate.toFixed(2)}%</b>
                  </div>
                  <div>
                    <span>{t.totalPayable}</span>
                    <b>
                      {formatNumber(totalPayable, lang)} {t.sar}
                    </b>
                  </div>
                </div>
              </div>
              <p className="estimate-disclaimer">{t.estimateDisclaimer}</p>
              <a className="primary calculator-cta" href="#inquiry">
                {t.inquireNow}
                <span aria-hidden="true">{lang === "ar" ? "←" : "→"}</span>
              </a>
            </div>
          </div>
        </section>
        <section className="steps-section section-pad" id="how-it-works">
          <div className="container">
            <div className="section-heading">
              <span className="section-kicker">{t.processKicker}</span>
              <h2>{t.helpTitle}</h2>
              <p>{t.processIntro}</p>
            </div>
            <div className="steps-grid">
              {[t.step1, t.step2, t.step3].map((step, i) => (
                <article className="step-card" key={step.title}>
                  <span className="step-number">
                    {new Intl.NumberFormat(lang, {
                      minimumIntegerDigits: 2,
                    }).format(i + 1)}
                  </span>
                  <h3>{step.title}</h3>
                  <p>{step.text}</p>
                </article>
              ))}
            </div>
          </div>
        </section>
        <section className="inquiry-section section-pad" id="inquiry">
          <div className="container inquiry-layout">
            <div className="inquiry-copy">
              <span className="section-kicker">{t.inquiryKicker}</span>
              <h2>{t.inquiryTitle}</h2>
              <p>{t.inquiryIntro}</p>
              
            </div>
            <section className="form-card" aria-labelledby="form-title">
              <div className="form-heading">
                <div className="heading-accent" />
                <h2 id="form-title">{t.formTitle}</h2>
                <p>{t.formIntro}</p>
              </div>
             
              <form onSubmit={submit} noValidate>
                <div className="field">
                  <label htmlFor="fullName">{t.fullName}</label>
                  <input
                    id="fullName"
                    name="fullName"
                    autoComplete="name"
                    placeholder={t.fullNamePlaceholder}
                    value={data.fullName}
                    onChange={(e) => change("fullName", e.target.value)}
                    maxLength={100}
                    required
                    aria-invalid={!!errors.fullName}
                    aria-describedby={
                      errors.fullName ? "fullName-error" : undefined
                    }
                    disabled={pending}
                  />
                  {fieldError("fullName")}
                </div>
                <div className="field">
                  <label htmlFor="iqama">{t.iqama}</label>
                  <input
                    id="iqama"
                    name="iqama"
                    inputMode="numeric"
                    autoComplete="off"
                    placeholder={t.iqamaPlaceholder}
                    value={data.iqama}
                    onChange={(e) => change("iqama", e.target.value)}
                    maxLength={10}
                    required
                    aria-invalid={!!errors.iqama}
                    aria-describedby={errors.iqama ? "iqama-error" : undefined}
                    disabled={pending}
                  />
                  {fieldError("iqama")}
                </div>
                <div className="field">
                  <label htmlFor="salary">{t.salary}</label>
                  <div className="salary-wrap">
                    <input
                      id="salary"
                      name="salary"
                      inputMode="decimal"
                      placeholder={t.salaryPlaceholder}
                      value={data.salary}
                      onChange={(e) => change("salary", e.target.value)}
                      maxLength={18}
                      required
                      aria-invalid={!!errors.salary}
                      aria-describedby={
                        errors.salary ? "salary-error" : undefined
                      }
                      disabled={pending}
                    />
                    <span className="currency">{t.sar}</span>
                  </div>
                  {fieldError("salary")}
                </div>
                <div className="field">
                  <label htmlFor="mobile">{t.mobile}</label>
                  <div className="phone-wrap" dir="ltr">
                    <select
                      aria-label={t.country}
                      value={data.country}
                      onChange={(e) => change("country", e.target.value)}
                      disabled={pending}
                    >
                      {countries.map((c) => (
                        <option key={c.code} value={c.code}>
                          {c.name} ({c.prefix})
                        </option>
                      ))}
                    </select>
                    <input
                      id="mobile"
                      name="mobile"
                      type="tel"
                      inputMode="tel"
                      autoComplete="tel-national"
                      placeholder={t.mobilePlaceholder}
                      value={data.mobile}
                      onChange={(e) => change("mobile", e.target.value)}
                      maxLength={25}
                      required
                      aria-invalid={!!errors.mobile}
                      aria-describedby={
                        errors.mobile ? "mobile-error" : undefined
                      }
                      disabled={pending}
                    />
                  </div>
                  {fieldError("mobile")}
                </div>
                <p className="data-note">{t.privacy}</p>
                {error && (
                  <div className="error-banner" role="alert">
                    {t[error]}
                  </div>
                )}
                <button
                  className="primary submit"
                  ref={submitButton}
                  disabled={pending}
                  type="submit"
                >
                  {pending && <span className="spinner" aria-hidden="true" />}
                  {pending ? t.submitting : t.submit}
                  <span className="arrow" aria-hidden="true">
                    {lang === "ar" ? "←" : "→"}
                  </span>
                </button>
              </form>
            </section>
          </div>
        </section>
        
      </main>
      <footer className="footer-wrap">
        <div className="container footer">
          <Logo />
          <span>
            © {new Date().getFullYear()} {t.rights}
          </span>
        </div>
      </footer>
      <dialog
        ref={dialog}
        className="success-dialog"
        aria-labelledby="success-title"
        onCancel={(e) => {
          e.preventDefault();
          closeDialog();
        }}
      >
        <button
          type="button"
          className="close"
          aria-label={t.close}
          onClick={closeDialog}
        >
          ×
        </button>
        <div className="success-mark" aria-hidden="true">
          <span>✓</span>
        </div>
        <h2 id="success-title">{t.successTitle}</h2>
        <p>{t.successText}</p>
        <div className="receipt">
          <span>{t.reference}</span>
          <strong dir="ltr">{reference}</strong>
          <button
            type="button"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(reference);
                setCopy("copied");
              } catch {
                setCopy("copyError");
              }
            }}
          >
            {t.copy}
          </button>
          {copy && <small role="status">{t[copy]}</small>}
        </div>
        <button
          type="button"
          className="primary"
          onClick={closeDialog}
          autoFocus
        >
          {t.done}
        </button>
      </dialog>
    </div>
  );
}
createRoot(document.getElementById("root")).render(<App />);
