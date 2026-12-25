import { textRoute } from "@sharadox/metadata-web-library/route";
import { llmsText } from "@sharadox/sharadox-web-library/utility/llms-text";
import { ACCOUNT_AGENT_GUIDE } from "@sharadox/sharadox-account-web-application/server/agent-guide";

/** A plain summary of Sharadox for AI assistants (llmstxt.org), and how agents use an account. */
export const { GET } = textRoute(() => `${llmsText()}\n${ACCOUNT_AGENT_GUIDE}`);
