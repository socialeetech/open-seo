import { PageFrame, PageHead } from "@/client/components/optic";
import { ChangeLogPanel } from "./ChangeLogPanel";
import { EditImpactPanel } from "./EditImpactPanel";
import { ExperimentsPanel } from "./ExperimentsPanel";
import { KeyEventHealthPanel } from "./KeyEventHealthPanel";
import { WordPressPanel } from "./WordPressPanel";

/** What changed on the site, which tests are running, and whether the numbers
 *  that judge them can be trusted. Mount with `key={projectId}`. */
export function LabPage({ projectId }: { projectId: string }) {
  return (
    <PageFrame
      head={
        <PageHead
          title="SEO Lab"
          description="Log changes, run tests with control pages and check that conversion tracking still works."
        />
      }
    >
      <div className="grid gap-4">
        <KeyEventHealthPanel projectId={projectId} />
        <WordPressPanel projectId={projectId} />
        <EditImpactPanel projectId={projectId} />
        <ChangeLogPanel projectId={projectId} />
        <ExperimentsPanel projectId={projectId} />
      </div>
    </PageFrame>
  );
}
