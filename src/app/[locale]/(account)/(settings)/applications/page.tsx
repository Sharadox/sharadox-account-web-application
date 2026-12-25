import { ACCOUNT_WORDS, say } from "@sharadox/account-web-library/account-words";
import { AccountSection } from "@sharadox/account-web-library/account-section";
import { ApplicationAccountList } from "@sharadox/account-web-library/application-account-list";
import { ApplicationList } from "@sharadox/account-web-library/application-list";
import { PunishmentReviewList } from "@sharadox/account-web-library/punishment-review-list";
import { accountWords } from "@sharadox/sharadox-web-library/content/account-rule";
import type { Locale } from "@sharadox/sharadox-web-library/content/locale/type";
import {
  addAccountRoleAction,
  addPunishmentRoleAction,
  addReturnAddressAction,
  createApplicationAction,
  createPunishmentAction,
  createRoleAction,
  createSecretAction,
  decidePunishmentReviewAction,
  defineActionAction,
  defineRuleAction,
  deleteActionAction,
  deleteApplicationAccountAction,
  deleteApplicationAction,
  deletePunishmentAction,
  deleteRoleAction,
  deleteRoleActionAction,
  deleteRuleAction,
  issuePunishmentAction,
  liftPunishmentAction,
  removeAccountRoleAction,
  removePunishmentRoleAction,
  removeReturnAddressAction,
  removeSecretAction,
  setLanguagesAction,
  setRoleActionAction,
  readApplicationAccountPageAction,
  readApplicationPageAction,
  readActionPageAction,
  readApplicationRolePageAction,
  readRoleMemberPageAction,
  readApplicationPunishmentPageAction,
  readApplicationRulePageAction,
  readIssuedPunishmentPageAction,
  readReturnAddressPageAction,
  readPunishmentReviewPageAction,
} from "@sharadox/sharadox-account-web-application/action/account";
import {
  applicationAccountData,
  applicationData,
  punishmentReviewData,
} from "@sharadox/sharadox-account-web-application/server/screen-data";

/**
 * Applications: the account's Application Accounts (the Applications it uses, each deletable on its own), the ones it
 * owns (Sign In with Sharadox: their Actions and ways, Roles, Punishments and Rules), and the Punishment Reviews asked of them. The account-area module has no
 * section for Application Accounts, so they head this page (outside the side menu).
 */
export default async function AccountApplications({ params }: PageProps<"/[locale]/applications">) {
  const locale = (await params).locale as Locale;
  const section = ACCOUNT_WORDS.section;
  const words = accountWords(locale);
  return (
    <>
      <AccountSection
        id="application-accounts"
        read={{ action: "application-account", way: "read" }}
        title={say(section.applicationAccounts, locale)}
        description={say(ACCOUNT_WORDS.sectionText.applicationAccounts, locale)}
      >
        <ApplicationAccountList
          locale={locale}
          applicationAccounts={applicationAccountData()}
          readApplicationAccountPage={readApplicationAccountPageAction}
          deleteApplicationAccount={deleteApplicationAccountAction.bind(null, locale)}
        />
      </AccountSection>
      <AccountSection
        id="applications"
        read={{ action: "application", way: "read" }}
        title={say(section.applications, locale)}
        description={say(ACCOUNT_WORDS.sectionText.applications, locale)}
      >
        <ApplicationList
          locale={locale}
          applications={applicationData()}
          readApplicationPage={readApplicationPageAction}
          readActionPage={readActionPageAction}
          readRolePage={readApplicationRolePageAction}
          readRoleMemberPage={readRoleMemberPageAction}
          readPunishmentPage={readApplicationPunishmentPageAction}
          readRulePage={readApplicationRulePageAction}
          readIssuedPunishmentPage={readIssuedPunishmentPageAction}
          readReturnAddressPage={readReturnAddressPageAction}
          words={words}
          createApplication={createApplicationAction.bind(null, locale)}
          deleteApplication={deleteApplicationAction.bind(null, locale)}
          defineAction={defineActionAction.bind(null, locale)}
          deleteAction={deleteActionAction.bind(null, locale)}
          createRole={createRoleAction.bind(null, locale)}
          deleteRole={deleteRoleAction.bind(null, locale)}
          setRoleAction={setRoleActionAction.bind(null, locale)}
          deleteRoleAction={deleteRoleActionAction.bind(null, locale)}
          addAccountRole={addAccountRoleAction.bind(null, locale)}
          removeAccountRole={removeAccountRoleAction.bind(null, locale)}
          createPunishment={createPunishmentAction.bind(null, locale)}
          deletePunishment={deletePunishmentAction.bind(null, locale)}
          addPunishmentRole={addPunishmentRoleAction.bind(null, locale)}
          removePunishmentRole={removePunishmentRoleAction.bind(null, locale)}
          defineRule={defineRuleAction.bind(null, locale)}
          deleteRule={deleteRuleAction.bind(null, locale)}
          addReturnAddress={addReturnAddressAction.bind(null, locale)}
          removeReturnAddress={removeReturnAddressAction.bind(null, locale)}
          createSecret={createSecretAction.bind(null, locale)}
          removeSecret={removeSecretAction.bind(null, locale)}
          setLanguages={setLanguagesAction.bind(null, locale)}
          issuePunishment={issuePunishmentAction.bind(null, locale)}
          liftPunishment={liftPunishmentAction.bind(null, locale)}
        />
      </AccountSection>
      <AccountSection
        id="punishment-reviews"
        read={{ action: "punishment-review", way: "read" }}
        title={say(section.punishmentReviews, locale)}
        description={say(ACCOUNT_WORDS.sectionText.punishmentReviews, locale)}
      >
        <PunishmentReviewList
          locale={locale}
          punishmentReviews={punishmentReviewData()}
          readPunishmentReviewPage={readPunishmentReviewPageAction}
          words={words}
          decidePunishmentReview={decidePunishmentReviewAction.bind(null, locale)}
        />
      </AccountSection>
    </>
  );
}
