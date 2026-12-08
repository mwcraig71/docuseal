/** The "‹ All apps" bar at the top of every STRSeal page, like the starter's AppShell. */

function escapeAttr(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
}

// DocuSeal's CSP allows inline styles but not inline scripts: the bar is HTML and CSS only.
export const BAR_CSS =
  ".ea-bar{display:flex;align-items:center;height:36px;padding:0 16px;border-bottom:1px solid #e5e7eb;background:#fff;font:500 14px/1 system-ui,-apple-system,'Segoe UI',sans-serif}" +
  ".ea-bar a{display:inline-flex;align-items:center;gap:4px;color:#6b7280;text-decoration:none}" +
  ".ea-bar a:hover{color:#111}.ea-bar svg{width:16px;height:16px}" +
  "@media print{.ea-bar{display:none}}";

export function barHtml(gatewayHome: string): string {
  return (
    `<style>${BAR_CSS}</style>` +
    `<div class="ea-bar"><a href="${escapeAttr(gatewayHome)}" title="Back to EveryApp">` +
    `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m15 18-6-6 6-6"/></svg>` +
    `All apps</a></div>`
  );
}

export const ICON = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="12" fill="#111111"/><circle cx="32" cy="32" r="18" fill="none" stroke="#C84810" stroke-width="4"/><circle cx="32" cy="32" r="11" fill="none" stroke="#fff" stroke-width="2"/><path d="M27 33l4 4 7-9" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
