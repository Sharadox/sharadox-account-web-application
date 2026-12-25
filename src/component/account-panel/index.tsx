import styles from "./index.module.scss";
import type { AccountPanelProperties } from "@sharadox/sharadox-account-web-application/component/account-panel/type";

/**
 * The card around the account site's forms (signing in, Sign In with Sharadox, turning a Communication off): on the
 * site's surface with its second line, as sharadox.com's contact form.
 *
 * @example
 * <AccountPanel><AuthenticationScreen … /></AccountPanel>
 */
export function AccountPanel({ children }: AccountPanelProperties) {
  return <div className={styles.card}>{children}</div>;
}
