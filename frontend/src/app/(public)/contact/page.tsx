import { AboutSectionMark } from "./about-section-mark";
import styles from "./contact-mobile.module.css";
import type { Metadata } from "next";

import { RichText } from "@/components/content/rich-text";
import { InstagramIcon, PhoneIcon, MailIcon, LocationIcon } from "@/components/layout/site-icons";
import { ButtonLink } from "@/components/ui/button-link";
import { Card } from "@/components/ui/card";
import { Container } from "@/components/ui/container";
import { getPublicSettings } from "@/lib/api/public-settings";
import { toPersianDigits } from "@/lib/persian-number";

export const metadata: Metadata = {
  title: "درباره و تماس با ما",
  alternates: { canonical: "/contact/" },
};

const fallback = {
  eyebrow: "درباره جهان باستان",
  title: "همراه شما برای تجربه‌ای مطمئن از سفر",
  intro:
    "جهان باستان با شناخت مقصد، برنامه‌ریزی دقیق و پشتیبانی انسانی، مسیر سفر را برای شما روشن و قابل اعتماد می‌کند.",
  storyTitle: "داستان ما",
  storyBody:
    "ما سفر را فقط رزرو نمی‌کنیم؛ تجربه‌ای هماهنگ از انتخاب مقصد تا بازگشت می‌سازیم.",
  valuesTitle: "ارزش‌های ما",
  valuesBody:
    "شفافیت، پاسخ‌گویی، انتخاب آگاهانه و احترام به زمان و بودجه مسافر، پایه تصمیم‌های ما هستند.",
  trustTitle: "اعتماد و اعتبار",
  trustBody:
    "اطلاعات روشن، خدمات بررسی‌شده و پشتیبانی پیش و حین سفر، تعهد ما به یک تجربه مطمئن است.",
  ctaLabel: "مشاهده تورها",
  ctaHref: "/tours/",
};

function readValue(
  values: Record<string, string>,
  key: string,
  defaultValue: string,
): string {
  return values[key]?.trim() || defaultValue;
}

const socialLabels = {
  linkedin: "لینکدین",
  instagram: "اینستاگرام",
  telegram: "تلگرام",
  whatsapp: "واتساپ",
} as const;

function socialAccount(name: string, href: string) {
  try {
    const url = new URL(href);
    const path = url.pathname.replace(/^\/+|\/+$/g, "");
    if (name === "instagram" && /(^|\.)instagram\.com$/.test(url.hostname) && path) return `@${path.split("/")[0]}`;
    return `${url.hostname.replace(/^www\./, "")}${path ? `/${path}` : ""}`;
  } catch { return href; }
}

const allowedMapHosts = [
  "google.com",
  "neshan.org",
  "balad.ir",
  "openstreetmap.org",
  "map.ir",
] as const;

const legacyOfficeMapEmbedUrl =
  "https://www.openstreetmap.org/export/embed.html?bbox=51.4121%2C35.7520%2C51.4321%2C35.7720&layer=mapnik&marker=35.7620%2C51.4221";
const legacyOfficeMapLinkUrl =
  "https://www.openstreetmap.org/?mlat=35.7620&mlon=51.4221#map=17/35.7620/51.4221";
const defaultOfficeMapEmbedUrl =
  "https://www.google.com/maps?q=Mirdamad%20Boulevard%2C%20between%20Modarres%20and%20Nelson%20Mandela%2C%20No.%20384%2C%20Tehran%2C%20Iran&output=embed";
const defaultOfficeMapLinkUrl =
  "https://www.google.com/maps/search/?api=1&query=Mirdamad%20Boulevard%2C%20between%20Modarres%20and%20Nelson%20Mandela%2C%20No.%20384%2C%20Tehran%2C%20Iran";

function safeHttpsUrl(value: string | undefined) {
  if (!value?.trim()) return null;
  try {
    const url = new URL(value.trim());
    return url.protocol === "https:" ? url.toString() : null;
  } catch {
    return null;
  }
}

function safeMapEmbedUrl(value: string | undefined) {
  const safeUrl = safeHttpsUrl(value);
  if (!safeUrl) return null;
  const hostname = new URL(safeUrl).hostname.toLowerCase();
  const allowed = allowedMapHosts.some(
    (host) => hostname === host || hostname.endsWith(`.${host}`),
  );
  return allowed ? safeUrl : null;
}

export default async function ContactPage() {
  const item = await getPublicSettings().catch(() => null);
  const values = item?.socialLinks ?? {};
  const sections = [
    {
      id: "story",
      title: readValue(values, "aboutStoryTitle", fallback.storyTitle),
      body: readValue(values, "aboutStoryBody", fallback.storyBody),
    },
    {
      id: "values",
      title: readValue(values, "aboutValuesTitle", fallback.valuesTitle),
      body: readValue(values, "aboutValuesBody", fallback.valuesBody),
    },
    {
      id: "trust",
      title: readValue(values, "aboutTrustTitle", fallback.trustTitle),
      body: readValue(values, "aboutTrustBody", fallback.trustBody),
    },
  ];
  const address = item?.address?.trim() ?? "";
  const mapTitle =
    item?.socialLinks.mapTitle?.trim() || "موقعیت دفتر جهان باستان";
  const configuredMapEmbedUrl = safeMapEmbedUrl(item?.socialLinks.mapEmbedUrl);
  const configuredMapLinkUrl = safeHttpsUrl(item?.socialLinks.mapLinkUrl);
  const mapEmbedUrl = configuredMapEmbedUrl && configuredMapEmbedUrl !== legacyOfficeMapEmbedUrl
    ? configuredMapEmbedUrl
    : defaultOfficeMapEmbedUrl;
  const mapLinkUrl = configuredMapLinkUrl && configuredMapLinkUrl !== legacyOfficeMapLinkUrl
    ? configuredMapLinkUrl
    : defaultOfficeMapLinkUrl;

  return (
    <Container className={`${styles.page} grid gap-6 py-5 [--container-max:48rem] sm:gap-8 sm:py-7`}>
      <h1 className="text-lg font-black leading-tight text-brand sm:text-xl">
        <span className={styles.desktopTitle}>درباره و تماس با {item?.siteName ?? "جهان باستان"}</span><span className={styles.mobileTitle}>درباره {item?.siteName ?? "جهان باستان"}</span>
      </h1>
      <section id="about" className={styles.about + " scroll-mt-24"} aria-labelledby="about-title">
        <div className={styles.intro}>
        <p className={styles.eyebrow + " text-sm font-bold text-brand"}>
          {readValue(values, "aboutEyebrow", fallback.eyebrow)}
        </p>
        <h2 id="about-title" className="mt-1 max-w-3xl text-lg font-black text-brand sm:text-xl">
          {readValue(values, "aboutTitle", fallback.title)}
        </h2>
        <p className="mt-1 max-w-3xl text-sm leading-6 text-muted">
          {readValue(values, "aboutIntro", fallback.intro)}
        </p>
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <ButtonLink href={readValue(values, "aboutCtaHref", fallback.ctaHref)} size="sm">
            {readValue(values, "aboutCtaLabel", fallback.ctaLabel)}
          </ButtonLink>
          <a className="text-sm font-bold text-brand underline underline-offset-4" href="#contact-details">
            راه‌های تماس
          </a>
        </div>

        </div>
        <div className={styles.story + " mt-4 grid gap-3"}>
          {sections.map((section) => (
            <Card className={`${styles.collapsibleCard} h-full`} key={section.id}>
              <details className={styles.mobileAccordion}>
                <summary><h3><AboutSectionMark chapter={section.id} />{section.title}</h3><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d="m6 9 6 6 6-6" /></svg></summary>
                <div className={styles.accordionBody}><RichText allowImages={false} content={section.body} /></div>
              </details>
              <div className={styles.desktopStory}>
                <h3 className="text-base font-black text-brand">{section.title}</h3>
                <RichText allowImages={false} className="text-sm text-muted [&_p]:my-2 [&_p]:leading-6" content={section.body} />
              </div>
            </Card>
          ))}
        </div>
      </section>

      <section id="contact-details" className={styles.contact + " scroll-mt-24"} aria-labelledby="contact-title">
        <h2 id="contact-title" className="mb-3 text-lg font-black text-brand sm:text-xl">تماس با ما</h2>
        <div className={styles.details + " grid gap-3 sm:grid-cols-2 lg:grid-cols-4"}>
          <Card>
            <h3 className={styles.desktopContactTitle + " text-base font-black"}>تلفن و ایمیل</h3>
            {item?.phone ? (
              <a className={styles.contactAction + " mt-2 block text-right text-sm font-bold text-brand"} dir="ltr" href={`tel:${item.phone.replace(/[۰-۹]/g, digit => String("۰۱۲۳۴۵۶۷۸۹".indexOf(digit))).replace(/[^+0-9]/g, "")}`}><PhoneIcon className={styles.actionIcon} /><span className={styles.actionText}><span className={styles.actionLabel}>تماس تلفنی</span><span dir="ltr">{item.phone}</span></span><span className={styles.actionHint}>تماس ←</span></a>
            ) : null}
            {item?.email ? (
              <a className={styles.contactAction + " mt-1 block text-right text-sm text-brand [overflow-wrap:anywhere]"} dir="ltr" href={`mailto:${item.email}`}><MailIcon className={styles.actionIcon} /><span className={styles.actionText}><span className={styles.actionLabel}>ارسال ایمیل</span><span dir="ltr">{item.email}</span></span><span className={styles.actionHint}>ارسال ←</span></a>
            ) : null}
          </Card>
          <Card>
            <h3 className="text-base font-black">آدرس دفتر</h3>
            <p className="mt-2 whitespace-pre-line text-sm leading-6 text-muted">{address || "آدرسی ثبت نشده است."}</p>
          </Card>
          <Card>
            <h3 className="text-base font-black">ساعات کاری</h3>
            <p className="mt-2 text-sm leading-6 text-muted">{item?.workingHours ? toPersianDigits(item.workingHours) : "ساعات کاری ثبت نشده است."}</p>
          </Card>
          <Card>
            <h3 className="text-base font-black">شبکه‌های اجتماعی</h3>
            <div className="mt-2 flex flex-wrap gap-2">
              {Object.entries(socialLabels).map(([name, label]) => {
                const href = values[name];
                return href ? (
                  <a className={`${styles.socialLink} inline-flex min-h-9 items-center rounded-lg border border-border px-2.5 text-sm font-bold text-brand`} href={href} key={name} rel="noreferrer" target="_blank">
                    {name === "instagram" ? <InstagramIcon className={styles.socialIcon} /> : name === "whatsapp" ? <svg className={styles.socialIcon} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path fillRule="evenodd" d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2Zm0 1.8a8.2 8.2 0 1 1-4.4 15.1l-.3-.2-2.7.7.7-2.6-.2-.3A8.2 8.2 0 0 1 12 3.8Z" clipRule="evenodd"/><path d="M8.2 6.8c-.2-.4-.4-.4-.7-.4H7c-.2 0-.5.1-.7.3-.3.3-.9.9-.9 2.2s.9 2.5 1 2.7c.2.2 1.8 2.9 4.5 3.9 2.2.9 2.7.7 3.2.6.5 0 1.6-.6 1.8-1.2.2-.6.2-1.1.1-1.2-.1-.1-.3-.2-.6-.3l-1.8-.9c-.3-.1-.5-.2-.7.2l-.8 1c-.2.2-.3.2-.6.1-.3-.1-1.2-.5-2.2-1.4-.8-.7-1.3-1.6-1.4-1.9-.2-.3 0-.4.1-.6l.5-.6.3-.5c.1-.2 0-.4 0-.5l-.9-2.1Z"/></svg> : null}
                    <span className={styles.socialText}><span>{label}</span><span className={styles.socialAccount} dir="ltr">{socialAccount(name, href)}</span></span>
                    <svg className={styles.socialArrow} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true"><path d="M7 17 17 7M7 7h10v10" /></svg>
                  </a>
                ) : null;
              })}
            </div>
          </Card>
        </div>
        {mapEmbedUrl ? (
          <section className={styles.map + " mt-4 overflow-hidden rounded-xl border border-border bg-surface"} aria-labelledby="contact-map-title">
            <div className="flex flex-col gap-3 border-b border-border p-3 sm:flex-row sm:items-center sm:justify-between sm:p-4">
              <div>
                <p className="inline-flex items-center gap-2 text-sm font-bold text-brand">
                  <LocationIcon className="size-5" />
                  موقعیت روی نقشه
                </p>
                <h3 id="contact-map-title" className="mt-1 text-base font-black">{mapTitle}</h3>
                {address ? <p className="mt-1 max-w-3xl text-sm leading-6 text-muted">{address}</p> : null}
              </div>
              {mapLinkUrl ? (
                <ButtonLink href={mapLinkUrl} target="_blank" rel="noreferrer" variant="accent" size="sm" className="w-full shrink-0 !text-white hover:!text-white sm:w-auto">
                  بازکردن نقشه و مسیریابی
                </ButtonLink>
              ) : null}
            </div>
            <iframe
              title={mapTitle}
              src={mapEmbedUrl}
              loading="lazy"
              referrerPolicy="no-referrer-when-downgrade"
              allowFullScreen
              className="h-36 w-full border-0 sm:h-44"
            />
          </section>
        ) : null}
      </section>
    </Container>
  );
}
