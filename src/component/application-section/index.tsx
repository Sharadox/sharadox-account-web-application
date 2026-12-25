import { Section } from "@sharadox/sharadox-web-library/component/section";
import styles from "./index.module.scss";
import type { ApplicationSectionProperties } from "@sharadox/sharadox-account-web-application/component/application-section/type";

/**
 * The one section of an application page, in sharadox.com's grid frame (its side rails), with an application's
 * spacing: below the fixed bar, about half a marketing section's room.
 *
 * @example
 * <ApplicationSection>{children}</ApplicationSection>
 */
export function ApplicationSection({ children }: ApplicationSectionProperties) {
  return (
    <Section className={styles.section} padded={false} crosses={false}>
      {children}
    </Section>
  );
}
