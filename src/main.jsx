import React, { useEffect, useMemo, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { getCountries, getCountryCallingCode, parsePhoneNumberFromString } from "libphonenumber-js/max";
import { translations, getInitialLanguage, latinDigits } from "./i18n.js";
import logo from "./images/logo.jpeg";
import heroImage from "./images/finance-hero.png";
import "./style.css";

const api = (import.meta.env.VITE_API_URL || "").replace(/\/$/, "");
const empty = { fullName: "", iqama: "", salary: "", mobile: "", country: "SA" };
const appReference = /^FIN-[A-F0-9]{16}$/;
const validIqama = value => {
  if (!/^[12]\d{9}$/.test(value)) return false;
  return [...value].reduce((sum, digit, index) => {
    let n = Number(digit);
    if (index % 2 === 0) n = n * 2 > 9 ? n * 2 - 9 : n * 2;
    return sum + n;
  }, 0) % 10 === 0;
};
const formatNumber = (value, locale) => new Intl.NumberFormat(locale, { maximumFractionDigits: 0 }).format(value);

function Logo({ label }) { return <a className="brand-logo-link" href="#top" aria-label={label}><img className="brand-logo" src={logo} alt="" /></a>; }
function Icon({ children }) { return <span className="field-icon" aria-hidden="true">{children}</span>; }

function App() {
  const [lang, setLang] = useState(getInitialLanguage);
  const [data, setData] = useState(empty);
  const [errors, setErrors] = useState({});
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [reference, setReference] = useState("");
  const [copy, setCopy] = useState("");
  const [demo, setDemo] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [openFaq, setOpenFaq] = useState(null);
  const [amount, setAmount] = useState(495000);
  const [months, setMonths] = useState(60);
  const t = translations[lang];
  const dialog = useRef(null), submitButton = useRef(null), submitting = useRef(false), requestId = useRef(null);
  const countries = useMemo(() => {
    const names = new Intl.DisplayNames([lang], { type: "region" });
    return getCountries().map(code => ({ code, name: names.of(code), prefix: `+${getCountryCallingCode(code)}` })).sort((a,b) => a.code === "SA" ? -1 : b.code === "SA" ? 1 : a.name.localeCompare(b.name, lang));
  }, [lang]);
  const monthly = Math.round((amount + (((amount * 2.15) / 100) * months) / 12) / months);
  const totalPayable = Math.round(amount + (((amount * 2.15) / 100) * months) / 12);

  useEffect(() => {
    document.documentElement.lang = lang; document.documentElement.dir = lang === "ar" ? "rtl" : "ltr";
    document.title = `${t.pageTitle} | ${t.brand}`;
    document.querySelector('meta[name=description]').content = t.heroText;
    try { localStorage.setItem("finance-language", lang); } catch {}
  }, [lang, t]);
  useEffect(() => { const controller = new AbortController(); fetch(`${api}/api/health`, { signal: controller.signal }).then(r => r.ok ? r.json() : null).then(r => setDemo(r?.mode === "demo")).catch(() => {}); return () => controller.abort(); }, []);
  useEffect(() => { if (reference && !dialog.current.open) dialog.current.showModal(); }, [reference]);
  function change(key, value) { requestId.current = null; setData(v => ({ ...v, [key]: value })); setErrors(v => ({ ...v, [key]: undefined })); setError(""); }
  function closeDialog() { dialog.current?.close(); setReference(""); setCopy(""); submitButton.current?.focus(); }
  async function submit(event) {
    event.preventDefault(); if (submitting.current) return;
    const next = {}, fullName = data.fullName.trim().replace(/\s+/gu, " "), iqama = latinDigits(data.iqama).replace(/\s/g, "");
    const salaryText = latinDigits(data.salary).replace(/[٬,\s]/g, "").replace(/٫/g, "."), basicSalary = Number(salaryText);
    if (fullName.length < 2 || fullName.length > 100 || !/^[\p{L}\p{M}][\p{L}\p{M}\s.'’\-]*$/u.test(fullName)) next.fullName = "nameError";
    if (!validIqama(iqama)) next.iqama = "iqamaError";
    if (!/^\d+(\.\d{1,2})?$/.test(salaryText) || !Number.isFinite(basicSalary) || basicSalary <= 0 || basicSalary > 10000000) next.salary = "salaryError";
    const phone = parsePhoneNumberFromString(latinDigits(data.mobile), data.country);
    if (!phone?.isValid() || phone.country !== data.country || !["MOBILE", "FIXED_LINE_OR_MOBILE"].includes(phone.getType())) next.mobile = "phoneError";
    setErrors(next); setError("");
    if (Object.keys(next).length) return document.getElementById(Object.keys(next)[0])?.focus();
    submitting.current = true; setPending(true);
    try {
      requestId.current ??= crypto.randomUUID();
      const res = await fetch(`${api}/api/applications`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ fullName, iqama, basicSalary, mobile: phone.number, country: data.country, language: lang, requestId: requestId.current }) });
      const result = await res.json().catch(() => ({}));
      if (!res.ok) { setError(res.status === 429 ? "rateError" : "genericError"); return; }
      if (!appReference.test(result.reference)) { setError("genericError"); return; }
      setReference(result.reference); setData(empty); requestId.current = null;
    } catch { setError("networkError"); } finally { submitting.current = false; setPending(false); }
  }
  const fieldError = key => errors[key] && <span className="field-error" id={`${key}-error`} role="alert">{t[errors[key]]}</span>;
  const nav = (target) => () => setMenuOpen(false);
  return <div className="app-shell" id="top">
    <header className="header"><div className="container header-inner">
      <Logo label={t.brand} />
      <nav className={menuOpen ? "site-nav is-open" : "site-nav"} aria-label={t.navigation}>
        <a href="#benefits" onClick={nav()}>{t.navBenefits}</a><a href="#how-it-works" onClick={nav()}>{t.navHow}</a><a href="#faq" onClick={nav()}>{t.navFaq}</a><a className="nav-cta" href="#inquiry" onClick={nav()}>{t.navStart}</a>
      </nav>
      <button className="language" type="button" aria-label={t.ariaLanguage} onClick={() => setLang(lang === "en" ? "ar" : "en")}><span aria-hidden="true">◎</span>{t.switch}</button>
      <button className="menu-toggle" type="button" aria-label={menuOpen ? t.closeMenu : t.openMenu} aria-expanded={menuOpen} onClick={() => setMenuOpen(v => !v)}><i/><i/><i/></button>
    </div></header>
    <main>
      <section className="hero"><div className="container hero-grid">
        <div className="hero-copy"><p className="eyebrow"><span/> {t.heroEyebrow}</p><h1>{t.heroTitle}</h1><p className="hero-text">{t.heroText}</p><div className="hero-actions"><a className="button primary" href="#inquiry">{t.heroCta}<b>→</b></a><p className="hero-trust"><i>✓</i>{t.heroTrust}</p></div></div>
        <div className="hero-visual"><div className="hero-image-frame"><img src={heroImage} alt="" /></div><div className="hero-floating top">✦ <span>{t.heroBadge}</span></div><div className="hero-floating bottom"><b>✓</b><span>{t.heroStat}</span></div></div>
      </div></section>
      <section className="section benefits" id="benefits"><div className="container"><div className="section-heading"><p className="eyebrow"><span/> {t.benefitKicker}</p><h2>{t.benefitTitle}</h2><p>{t.benefitText}</p></div><div className="benefit-grid">{t.benefits.map(item => <article className="benefit-card" key={item.title}><div className="benefit-icon">{item.icon}</div><h3>{item.title}</h3><p>{item.text}</p></article>)}</div></div></section>
      <section className="section how" id="how-it-works"><div className="container"><div className="section-heading"><p className="eyebrow"><span/> {t.howKicker}</p><h2>{t.howTitle}</h2><p>{t.howText}</p></div><div className="steps">{t.steps.map(step => <article className="step" key={step.number}><span>{step.number}</span><div><h3>{step.title}</h3><p>{step.text}</p></div></article>)}</div></div></section>
      <section className="section calculator"><div className="container calculator-grid"><div className="calculator-copy"><p className="eyebrow"><span/> {t.calcKicker}</p><h2>{t.calcTitle}</h2><p>{t.calcText}</p><a className="text-cta" href="#inquiry">{t.calcCta} <b>→</b></a></div><div className="calculator-card"><div className="range-field"><div className="range-label"><label htmlFor="amount">{t.financeAmount}</label><output>{formatNumber(amount, t.locale)} <small>{t.sar}</small></output></div><input id="amount" className="range" type="range" min="10000" max="1500000" step="5000" value={amount} onChange={e => setAmount(Number(e.target.value))} style={{'--progress': `${((amount - 10000) / 1490000) * 100}%`}}/><div className="range-limits"><span>10,000</span><span>1,500,000</span></div></div><div className="range-field"><div className="range-label"><label htmlFor="months">{t.repaymentTerm}</label><output>{formatNumber(months, t.locale)} <small>{t.months}</small></output></div><input id="months" className="range" type="range" min="6" max="60" step="6" value={months} onChange={e => setMonths(Number(e.target.value))} style={{'--progress': `${((months - 6) / 54) * 100}%`}}/><div className="range-limits"><span>6</span><span>60</span></div></div><div className="estimate"><span>{t.estimatedPayment}</span><strong>{formatNumber(monthly, t.locale)} <small>{t.sar}</small></strong><div><p><span>{t.totalPayable}</span><b>{formatNumber(totalPayable, t.locale)} {t.sar}</b></p><p><span>{t.annualProfit}</span><b>2.15%</b></p></div></div><p className="calc-disclaimer">{t.calcDisclaimer}</p></div></div></section>
      <section className="section inquiry" id="inquiry"><div className="container inquiry-grid"><div className="inquiry-copy"><p className="eyebrow"><span/> {t.formKicker}</p><h2>{t.formTitle}</h2><p>{t.formText}</p><div className="inquiry-note"><b>✓</b><span>{t.privacy}</span></div></div>
        <section className="form-card" aria-label={t.formTitle}><form onSubmit={submit} noValidate>{demo && <p className="demo-banner">{t.demo}</p>}
          <div className="field"><label htmlFor="fullName">{t.fullName}</label><div className="input-wrap"><Icon>◯</Icon><input id="fullName" name="fullName" autoComplete="name" placeholder={t.fullNamePlaceholder} value={data.fullName} onChange={e => change("fullName", e.target.value)} maxLength={100} required aria-invalid={!!errors.fullName} aria-describedby={errors.fullName ? "fullName-error" : undefined} disabled={pending}/></div>{fieldError("fullName")}</div>
          <div className="form-row"><div className="field"><label htmlFor="iqama">{t.iqama}</label><div className="input-wrap"><Icon>▣</Icon><input id="iqama" name="iqama" inputMode="numeric" autoComplete="off" placeholder={t.iqamaPlaceholder} value={data.iqama} onChange={e => change("iqama", e.target.value)} maxLength={10} required aria-invalid={!!errors.iqama} aria-describedby={errors.iqama ? "iqama-error" : undefined} disabled={pending}/></div>{fieldError("iqama")}</div>
          <div className="field"><label htmlFor="salary">{t.salary}</label><div className="input-wrap"><Icon>◈</Icon><input id="salary" name="salary" inputMode="decimal" placeholder={t.salaryPlaceholder} value={data.salary} onChange={e => change("salary", e.target.value)} maxLength={18} required aria-invalid={!!errors.salary} aria-describedby={errors.salary ? "salary-error" : undefined} disabled={pending}/><small>{t.sar}</small></div>{fieldError("salary")}</div></div>
          <div className="field"><label htmlFor="mobile">{t.mobile}</label><div className="phone-wrap"><select aria-label={t.country} value={data.country} onChange={e => change("country", e.target.value)} disabled={pending}>{countries.map(c => <option key={c.code} value={c.code}>{c.name} ({c.prefix})</option>)}</select><div className="input-wrap"><Icon>⌕</Icon><input id="mobile" name="mobile" type="tel" inputMode="tel" autoComplete="tel-national" placeholder={t.mobilePlaceholder} value={data.mobile} onChange={e => change("mobile", e.target.value)} maxLength={25} required aria-invalid={!!errors.mobile} aria-describedby={errors.mobile ? "mobile-error" : undefined} disabled={pending}/></div></div>{fieldError("mobile")}</div>
          {error && <div className="error-banner" role="alert">{t[error]}</div>}<button ref={submitButton} className="button primary submit" disabled={pending} type="submit">{pending && <i className="spinner"/>}{pending ? t.submitting : t.submit}<b>→</b></button>
        </form></section>
      </div></section>
      <section className="section faq" id="faq"><div className="container faq-grid"><div className="faq-copy"><p className="eyebrow"><span/> {t.faqKicker}</p><h2>{t.faqTitle}</h2><p>{t.faqText}</p></div><div className="faq-list">{t.faq.map((item,index) => <article className={openFaq === index ? "faq-item open" : "faq-item"} key={item.q}><button type="button" aria-expanded={openFaq === index} onClick={() => setOpenFaq(openFaq === index ? null : index)}><span>{item.q}</span><b>+</b></button><div className="faq-answer"><p>{item.a}</p></div></article>)}</div></div></section>
    </main>
    <footer className="footer"><div className="container footer-inner"><div><Logo label={t.brand}/><p>{t.footerText}</p></div><div><span>{t.footerLinks}</span><small>© {new Date().getFullYear()} {t.rights}</small></div></div></footer>
    <dialog ref={dialog} className="success-dialog" aria-labelledby="success-title" onCancel={e => { e.preventDefault(); closeDialog(); }}><button className="close" type="button" onClick={closeDialog} aria-label={t.close}>×</button><div className="success-mark"><span>✓</span></div><h2 id="success-title">{t.successTitle}</h2><p>{t.successText}</p><div className="receipt"><span>{t.reference}</span><strong dir="ltr">{reference}</strong><button type="button" onClick={async () => { try { await navigator.clipboard.writeText(reference); setCopy("copied"); } catch { setCopy("copyError"); } }}>{t[copy] || t.copy}</button></div><button type="button" className="button primary modal-done" onClick={closeDialog}>{t.done}</button></dialog>
  </div>;
}
createRoot(document.getElementById("root")).render(<App />);
