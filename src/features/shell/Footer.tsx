import { getMessages, type Locale } from "@/i18n/messages";

type FooterProps = {
  locale?: Locale;
};

/* Brin feuillu central : une tige courbe portant des feuilles alternées,
   dessiné au trait pour rester discret dans les deux thèmes. */
function Sprig() {
  return (
    <svg
      className="app-footer-sprig"
      viewBox="0 0 120 32"
      width="120"
      height="32"
      aria-hidden="true"
      focusable="false"
    >
      <path className="sprig-stem" d="M4 20 C 30 10, 50 26, 60 16 S 94 8, 116 18" />
      <path className="sprig-leaf" d="M22 15 C 20 7, 27 3, 32 4 C 32 10, 28 15, 22 15 Z" />
      <path className="sprig-leaf" d="M40 20 C 44 27, 52 28, 55 25 C 51 20, 45 18, 40 20 Z" />
      <path className="sprig-leaf sprig-leaf-main" d="M60 16 C 55 8, 58 1, 64 0 C 67 6, 65 13, 60 16 Z" />
      <path className="sprig-leaf" d="M76 12 C 76 4, 83 1, 88 3 C 87 9, 82 13, 76 12 Z" />
      <path className="sprig-leaf" d="M96 12 C 99 19, 106 21, 110 18 C 107 13, 101 10, 96 12 Z" />
      <circle className="sprig-bud" cx="116" cy="18" r="1.8" />
      <circle className="sprig-bud" cx="4" cy="20" r="1.8" />
    </svg>
  );
}

/* Grande feuille nervurée en filigrane, en fond de pied de page. */
function LeafWatermark({ className }: { className: string }) {
  return (
    <svg className={className} viewBox="0 0 100 140" aria-hidden="true" focusable="false">
      <path d="M50 138 C 50 110, 50 60, 50 8" />
      <path d="M50 8 C 90 30, 96 90, 50 130 C 4 90, 10 30, 50 8 Z" />
      <path d="M50 40 L 72 28 M50 60 L 80 48 M50 80 L 82 70 M50 100 L 74 94" />
      <path d="M50 40 L 28 28 M50 60 L 20 48 M50 80 L 18 70 M50 100 L 26 94" />
    </svg>
  );
}

export function Footer({ locale = "fr" }: FooterProps) {
  const messages = getMessages(locale);
  const year = new Date().getFullYear();

  return (
    <footer className="app-footer">
      <LeafWatermark className="app-footer-watermark app-footer-watermark-left" />
      <LeafWatermark className="app-footer-watermark app-footer-watermark-right" />

      <div className="app-footer-ornament">
        <span className="app-footer-rule" />
        <Sprig />
        <span className="app-footer-rule" />
      </div>

      <p className="app-footer-copyright">
        {messages.footer.copyright.replace("{year}", String(year))}
      </p>
    </footer>
  );
}
