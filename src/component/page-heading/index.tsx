import { Eyebrow } from "@sharadox/sharadox-web-library/component/eyebrow";
import styles from "./index.module.scss";
import type { PageHeadingProperties } from "@sharadox/sharadox-account-web-application/component/page-heading/type";

/** A page's own heading (the page's one h1), with its eyebrow and a sentence or two, as sharadox.com's sections open. */
export function PageHeading({ eyebrow, title, text }: PageHeadingProperties) {
  return (
    <header className={styles.heading}>
      <Eyebrow>{eyebrow}</Eyebrow>
      <h1>{title}</h1>
      {text && <p>{text}</p>}
    </header>
  );
}
