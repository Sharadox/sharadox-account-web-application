import { expect } from "@sharadox/test-web-library/end-to-end-test";
import { describeBarFit } from "@sharadox/test-web-library/bar-fit-suite";
import { signUp, unique } from "@sharadox/sharadox-account-web-application/test/end-to-end-account";

// The bar never overflows, whatever the words and the language: it measures itself and moves what doesn't fit into
// the phone menu. Signed out, and signed in (the bell and the Avatar), with the lockup's longer Portuguese word.
describeBarFit({
  paths: ["/en/rules", "/pt/rules"],
  states: [
    {
      name: "signed out",
      shown: (page) =>
        expect(page.getByRole("banner").getByRole("link", { name: /^(Sign In|Iniciar Sessão)$/ })).toBeVisible(),
    },
    {
      name: "signed in",
      prepare: async (page) => {
        const identifier = `bar-${unique()}`;
        await signUp(page, `${identifier}@example.com`, identifier);
      },
      shown: (page) => expect(page.getByRole("banner").getByRole("button", { name: /Ana Silva/ })).toBeVisible(),
    },
  ],
});
