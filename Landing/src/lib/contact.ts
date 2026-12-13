export interface ContactLinkRow {
  id: "email" | "github" | "source" | "portfolio";
  label: string;
  displayValue: string;
  href: string;
  external?: boolean;
}

export const CONTACT_MARK = "APEX";
export const CONTACT_LABEL = "CONTACT";
export const CONTACT_CREDIT = "Directed & built by Mohammed Qambar Syed";
export const CONTACT_STAMP = "LOCAL-FIRST PYTHON // 3.10+ // MIT";
export const QR_SOURCE_URL = "https://github.com/Qambar-dev-0207/Apex";

/** Optional phone field intentionally unset & unrendered unless owner populates it. */
export const CONTACT_PHONE: string | null = null;

/**
 * Assemble email at runtime rather than shipping a literal mailto string
 * in the static server HTML payload.
 */
export function getContactEmail(): string {
  const user = ["work", "qambar"].join(".");
  const domain = ["gmail", "com"].join(".");
  return `${user}@${domain}`;
}

export function getContactRows(includeRuntimeEmail = true): ContactLinkRow[] {
  const email = includeRuntimeEmail ? getContactEmail() : "";
  const rows: ContactLinkRow[] = [];
  if (includeRuntimeEmail && email) {
    rows.push({
      id: "email",
      label: "EMAIL",
      displayValue: email,
      href: `mailto:${email}`,
      external: false,
    });
  }
  rows.push(
    {
      id: "github",
      label: "GITHUB",
      displayValue: "github.com/Qambar-dev-0207",
      href: "https://github.com/Qambar-dev-0207",
      external: true,
    },
    {
      id: "source",
      label: "SOURCE",
      displayValue: "github.com/Qambar-dev-0207/Apex",
      href: "https://github.com/Qambar-dev-0207/Apex",
      external: true,
    },
    {
      id: "portfolio",
      label: "PORTFOLIO",
      displayValue: "qambar.me",
      href: "https://qambar.me",
      external: true,
    }
  );
  return rows;
}

/** Canonical strings printed onto Shot 08 letterhead for parity testing. */
export function getContactSheetStrings(): string[] {
  const rows = getContactRows(true);
  const strings = [
    CONTACT_MARK,
    CONTACT_LABEL,
    CONTACT_CREDIT,
    CONTACT_STAMP,
    ...rows.flatMap((r) => [r.label, r.displayValue]),
  ];
  if (CONTACT_PHONE) strings.push(CONTACT_PHONE);
  return strings;
}
