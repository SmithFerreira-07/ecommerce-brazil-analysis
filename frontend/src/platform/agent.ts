import { createAgent, registerTools } from "@ui-sdk/react/agent";

export const agent = createAgent({ allow: (step) => !step.confirm });

registerTools(agent, { allow: () => true });
