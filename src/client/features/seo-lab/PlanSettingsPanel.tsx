import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { getStandardErrorMessage } from "@/client/lib/error-messages";
import { saveSeoPlanSettings } from "@/serverFunctions/seoLab";
import type { PlanSettings } from "@/shared/seo-plan/types";

function parse(text: string): string[] {
  const seen = new Set<string>();
  for (const part of text.split(/[\n,]/)) {
    const term = part.trim().toLowerCase();
    if (term) seen.add(term.slice(0, 60));
  }
  return [...seen].slice(0, 40);
}

export function PlanSettingsPanel({
  projectId,
  settings,
}: {
  projectId: string;
  settings: PlanSettings;
}) {
  const client = useQueryClient();
  const [priority, setPriority] = useState(settings.priorityTerms.join(", "));
  const [ignore, setIgnore] = useState(settings.ignoreTerms.join(", "));
  const save = useMutation({
    mutationFn: () =>
      saveSeoPlanSettings({
        data: {
          projectId,
          priorityTerms: parse(priority),
          ignoreTerms: parse(ignore),
        },
      }),
    onSuccess: () => {
      toast.success("Saved. The plan now uses these words.");
      void client.invalidateQueries({
        queryKey: ["seoLab", "seoPlan", projectId],
      });
    },
    onError: (error) => toast.error(getStandardErrorMessage(error)),
  });
  return (
    <div className="grid max-w-[640px] gap-3 text-[13px]">
      <label className="grid gap-1">
        <span className="font-medium">Words that matter to the business</span>
        <span className="text-[var(--o-ink-2)]">
          Searches containing any of these get a higher score. Think treatments,
          prices, "near me", the service you sell. Separate with commas.
        </span>
        <textarea
          className="o-input min-h-[70px]"
          value={priority}
          onChange={(event) => setPriority(event.target.value)}
          placeholder="cost, price, hospital, near me"
        />
      </label>
      <label className="grid gap-1">
        <span className="font-medium">Words to leave out</span>
        <span className="text-[var(--o-ink-2)]">
          Searches containing these are skipped everywhere. Add the brand name,
          since people who already know you aren't an opportunity.
        </span>
        <textarea
          className="o-input min-h-[70px]"
          value={ignore}
          onChange={(event) => setIgnore(event.target.value)}
          placeholder="socialee"
        />
      </label>
      <div>
        <button
          type="button"
          className="o-btn o-btn-primary"
          disabled={save.isPending}
          onClick={() => save.mutate()}
        >
          Save
        </button>
      </div>
    </div>
  );
}
