import { useQuery } from "@tanstack/react-query";
import { CheckCircleIcon, WarningIcon } from "@phosphor-icons/react";
import { Panel, SectionMessage } from "@/client/components/optic";
import { getStandardErrorMessage } from "@/client/lib/error-messages";
import { keyEventActivityQuery } from "./seoLabQueries";

/** Tells you when GA4 stopped counting conversions, before anyone builds a
 *  conclusion on a column of zeros. Waits quietly when GA4 isn't connected. */
export function KeyEventHealthPanel({ projectId }: { projectId: string }) {
  const query = useQuery(keyEventActivityQuery(projectId));
  if (query.isPending) return null;
  if (query.isError) {
    return (
      <Panel>
        <SectionMessage
          icon={WarningIcon}
          tone="warn"
          title="GA4 key events couldn't be checked"
        >
          {getStandardErrorMessage(query.error)}
        </SectionMessage>
      </Panel>
    );
  }
  const { status, message, current, previous } = query.data;
  const healthy = status === "ok";
  return (
    <Panel>
      <SectionMessage
        icon={healthy ? CheckCircleIcon : WarningIcon}
        tone={healthy ? "ok" : status === "low_traffic" ? "warn" : "bad"}
        title={healthy ? "GA4 key events are firing" : "Check GA4 key events"}
      >
        {`${message} Last 28 days: ${current.keyEvents} key events on ${current.sessions} sessions. Before that: ${previous.keyEvents} on ${previous.sessions}.`}
      </SectionMessage>
    </Panel>
  );
}
