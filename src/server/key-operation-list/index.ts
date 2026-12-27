import { z } from "zod";
import { addAccountKeyPasskeyWrap } from "@sharadox/account-web-library/account-key-passkey-wrap-add";
import { createAccountKey } from "@sharadox/account-web-library/account-key-create";
import { readAccountKey } from "@sharadox/account-web-library/account-key-read";
import { setAccountKeyRecovery } from "@sharadox/account-web-library/account-key-recovery-set";
import { deletePasskey } from "@sharadox/account-web-library/passkey-delete";
import { completePasskeyRegistration } from "@sharadox/account-web-library/passkey-registration-complete";
import { startPasskeyRegistration } from "@sharadox/account-web-library/passkey-registration-start";
import { startPasskeyUnlock } from "@sharadox/account-web-library/passkey-unlock-start";
import { verifyPasskeyUnlock } from "@sharadox/account-web-library/passkey-unlock-verify";
import { operation } from "@sharadox/sharadox-account-web-application/server/account-operation-list";
import type { SomeAccountOperation } from "@sharadox/sharadox-account-web-application/server/account-operation/type";
import {
  done,
  fromFlag,
  fromStatus,
  refused,
} from "@sharadox/sharadox-account-web-application/server/operation-result";

// What a client sends is checked for its size here and for its shape by the account library (`/encrypted-value-shape`).
const value = z.string().max(4_000);
const id = z.uuid();
/** A passkey's answer to the browser's ceremony (WebAuthn's JSON). */
const RESPONSE = z.record(z.string(), z.unknown());
/** The words of the passkey panel's refusals (`explainRefusal`). */
const PASSKEY_REASONS: Record<string, string> = { invalid: "passkey-invalid", known: "passkey-known" };

/**
 * What the account's screens do with passkeys and the end-to-end keys (Authentication's Passkeys, the Encryption
 * area), as account operations with the same checks as every other (the Action `passkey` asks for a recent
 * Authentication; `account-key` for none), run by the site's server actions. For agents and the domain's products the
 * same are the account library's key routes, at each one's `path` under `/api/` (`answerKeyRoute`, mounted by
 * src/server/key-route), so they are not in `ACCOUNT_OPERATIONS` (`/api/account/<path>`). The keys stay sealed: the
 * server keeps only what it can never open; a passkey's PRF output never leaves the browser.
 *
 * @example
 * const { result } = await runAccountOperation(KEY_OPERATIONS, "account-key-read", {}, context);
 */
export const KEY_OPERATIONS = [
  operation({
    name: "passkey-registration-start",
    path: "passkey/registration/start",
    summary: "Starts adding a passkey: the options of the browser's ceremony (with PRF asked for).",
    access: { action: "passkey", way: "create" },
    input: z.object({}),
    run: async ({ server, accountId, now }) =>
      server.relyingParty
        ? done({
            options: await startPasskeyRegistration(server, { accountId, relyingParty: server.relyingParty, now }),
          })
        : refused("passkey"),
  }),
  operation({
    name: "passkey-registration-complete",
    path: "passkey/registration/complete",
    summary: "Adds the passkey the device made, Required or not.",
    access: { action: "passkey", way: "create" },
    input: z.object({ response: RESPONSE, required: z.boolean().default(false) }),
    creates: { proof: false },
    ownTransaction: true,
    changes: "account",
    run: async ({ server, accountId, now }, { response, required }) => {
      if (!server.relyingParty) return refused("passkey");
      const added = await completePasskeyRegistration(server, {
        accountId,
        relyingParty: server.relyingParty,
        response,
        required,
        now,
      });
      if (!added.added) return refused(PASSKEY_REASONS[added.reason] ?? added.reason);
      const { authenticationMethodId, passkeyId, prf } = added;
      return done({ authenticationMethodId, passkeyId, prf });
    },
  }),
  operation({
    name: "passkey-delete",
    path: "passkey/delete",
    summary: "Deletes a passkey (and its wrap of the account key).",
    access: { action: "passkey", way: "delete" },
    input: z.object({ authenticationMethodId: id }),
    changes: "account",
    run: async ({ server, accountId }, { authenticationMethodId }) =>
      fromFlag(await deletePasskey(server.database, { accountId, authenticationMethodId }), "deleted"),
  }),
  operation({
    name: "account-key-read",
    path: "account/key/read",
    summary: "The account's end-to-end keys as the server keeps them (sealed), for the browser to open.",
    access: { action: "account-key", way: "read" },
    input: z.object({}),
    run: async ({ server, accountId }) => done({ key: (await readAccountKey(server.database, { accountId })) ?? null }),
  }),
  operation({
    name: "account-key-create",
    path: "account/key/create",
    summary:
      "Sets the account's end-to-end encryption up: its public keys, its private keys sealed, the recovery wrap.",
    access: { action: "account-key", way: "create" },
    input: z.object({
      encryptionPublicKey: value,
      signingPublicKey: value,
      privateKeyCiphertext: value,
      recoveryWrappedKey: value,
    }),
    ownTransaction: true,
    changes: "account",
    run: async ({ server, accountId, now }, input) =>
      fromFlag(await createAccountKey(server.database, { accountId, ...input, now }), "created"),
  }),
  operation({
    name: "account-key-recovery-set",
    path: "account/key/recovery/set",
    summary: "A new recovery phrase: the account key wrapped by it (the old phrase stops working).",
    access: { action: "account-key", way: "write" },
    input: z.object({ wrappedKey: value }),
    changes: "account",
    run: async ({ server, accountId, now }, { wrappedKey }) =>
      fromFlag(await setAccountKeyRecovery(server.database, { accountId, wrappedKey, now }), "set"),
  }),
  operation({
    name: "account-key-passkey-wrap-add",
    path: "account/key/wrap/add",
    summary: "Lets a passkey open the account's data: the account key wrapped by its PRF output.",
    access: { action: "account-key", way: "write" },
    input: z.object({ passkeyId: id, salt: value, wrappedKey: value }),
    ownTransaction: true,
    changes: "account",
    run: async ({ server, accountId, now }, input) =>
      fromFlag(await addAccountKeyPasskeyWrap(server.database, { accountId, ...input, now }), "added"),
  }),
  operation({
    name: "passkey-unlock-start",
    path: "account/key/passkey/authentication/start",
    summary: "Starts opening the account's data with one of its passkeys (or the one named): the ceremony's options.",
    access: { action: "account-key", way: "read" },
    input: z.object({ passkeyId: id.optional() }),
    run: async ({ server, accountId, clientAddress, now }, { passkeyId }) => {
      const started = await startPasskeyUnlock(server, {
        accountId,
        ...(passkeyId ? { passkeyId } : {}),
        clientAddress,
        now,
      });
      return started.status === "started" ? done({ options: started.options }) : fromStatus(started);
    },
  }),
  operation({
    name: "passkey-unlock-verify",
    path: "account/key/passkey/authentication/verify",
    summary: "Checks the passkey's answer: which passkey it was, so the browser unwraps the key with its PRF output.",
    access: { action: "account-key", way: "read" },
    input: z.object({ response: RESPONSE }),
    run: async ({ server, accountId, now }, { response }) => {
      const verified = await verifyPasskeyUnlock(server, { accountId, response, now });
      return verified.verified ? done({ passkeyId: verified.passkeyId }) : refused("passkey");
    },
  }),
] as const satisfies readonly SomeAccountOperation[];

/** The name of one of the key operations. */
export type KeyOperationName = (typeof KEY_OPERATIONS)[number]["name"];
