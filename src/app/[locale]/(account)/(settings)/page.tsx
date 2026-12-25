import { ACCOUNT_WORDS, say } from "@sharadox/account-web-library/account-words";
import { AccountSection } from "@sharadox/account-web-library/account-section";
import { AvatarCard } from "@sharadox/account-web-library/avatar-card";
import { IdentifierCard } from "@sharadox/account-web-library/identifier-card";
import { LanguageCard } from "@sharadox/account-web-library/language-card";
import { NameCard } from "@sharadox/account-web-library/name-card";
import { RoleList } from "@sharadox/account-web-library/role-list";
import { accountWords } from "@sharadox/sharadox-web-library/content/account-rule";
import type { Locale } from "@sharadox/sharadox-web-library/content/locale/type";
import {
  changeAvatarAction,
  changeIdentifierAction,
  changeLanguageAction,
  changeNameAction,
  identifierAvailabilityAction,
  removeAvatarAction,
  readRolePageAction,
} from "@sharadox/sharadox-account-web-application/action/account";
import {
  avatarData,
  identifierData,
  languageData,
  nameData,
  roleData,
} from "@sharadox/sharadox-account-web-application/server/screen-data";

/** Profile: the Avatar, the Name, the Identifier, the language and the Roles given to the account. */
export default async function AccountProfile({ params }: PageProps<"/[locale]">) {
  const locale = (await params).locale as Locale;
  const section = ACCOUNT_WORDS.section;
  return (
    <>
      <AccountSection
        id="avatar"
        read={{ action: "avatar", way: "read" }}
        title={say(section.avatar, locale)}
        description={say(ACCOUNT_WORDS.sectionText.avatar, locale)}
      >
        <AvatarCard
          locale={locale}
          account={avatarData()}
          changeAvatar={changeAvatarAction.bind(null, locale)}
          removeAvatar={removeAvatarAction.bind(null, locale)}
        />
      </AccountSection>
      <AccountSection
        id="name"
        read={{ action: "account", way: "read" }}
        title={say(section.name, locale)}
        description={say(ACCOUNT_WORDS.sectionText.name, locale)}
      >
        <NameCard locale={locale} name={nameData()} changeName={changeNameAction.bind(null, locale)} />
      </AccountSection>
      <AccountSection
        id="identifier"
        read={{ action: "account", way: "read" }}
        title={say(section.identifier, locale)}
        description={say(ACCOUNT_WORDS.sectionText.identifier, locale)}
      >
        <IdentifierCard
          locale={locale}
          identifier={identifierData()}
          identifierAvailability={identifierAvailabilityAction.bind(null, locale)}
          setAccountIdentifier={changeIdentifierAction.bind(null, locale)}
        />
      </AccountSection>
      <AccountSection
        id="language"
        read={{ action: "account-language", way: "read" }}
        title={say(section.language, locale)}
        description={say(ACCOUNT_WORDS.sectionText.language, locale)}
      >
        <LanguageCard
          locale={locale}
          language={languageData()}
          changeLanguage={changeLanguageAction.bind(null, locale)}
        />
      </AccountSection>
      <AccountSection
        id="roles"
        read={{ action: "account-role", way: "read" }}
        title={say(section.roles, locale)}
        description={say(ACCOUNT_WORDS.sectionText.roles, locale)}
      >
        <RoleList
          locale={locale}
          roles={roleData()}
          readAccountRolePage={readRolePageAction}
          words={accountWords(locale)}
        />
      </AccountSection>
    </>
  );
}
