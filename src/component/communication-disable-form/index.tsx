"use client";

import { useActionState } from "react";
import { Button } from "@sharadox/interface-web-library/button";
import { ACCOUNT_WORDS, say } from "@sharadox/account-web-library/account-words";
import type { CommunicationDisableFormProperties } from "@sharadox/sharadox-account-web-application/component/communication-disable-form/type";

type State = "asking" | "done" | "expired";

/**
 * The page of an inactivity warning's link: it asks before turning the Communication off for the Email the link was
 * sent to (opening a link must change nothing: mail scanners open them), then says it is off, or that the link no
 * longer works.
 *
 * @example
 * <CommunicationDisableForm locale="pt" ticket={ticket} disable={disableCommunicationFromLinkAction} />
 */
export function CommunicationDisableForm({ locale, ticket, disable }: CommunicationDisableFormProperties) {
  const words = ACCOUNT_WORDS.communicationLink;
  const [state, turnOff, pending] = useActionState<State>(
    async () => ((await disable(ticket)) === null ? "done" : "expired"),
    ticket ? "asking" : "expired",
  );
  return (
    <form action={turnOff}>
      <h1>{say(words.heading, locale)}</h1>
      {state === "asking" && (
        <>
          <p>{say(words.text, locale)}</p>
          <Button type="submit" pending={pending} pendingLabel={say(words.turningOff, locale)}>
            {say(words.turnOff, locale)}
          </Button>
        </>
      )}
      {state === "done" && <p role="status">{say(words.turnedOff, locale)}</p>}
      {state === "expired" && <p role="status">{say(words.expired, locale)}</p>}
    </form>
  );
}
