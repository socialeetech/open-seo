import { useId } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/client/components/ui/select";
import { projectsQueryOptions } from "@/client/features/projects/projectQueries";
import { Row, Section } from "@/client/features/settings/optic/layout";
import { setProjectParent } from "@/serverFunctions/projects";
import type { ProjectSummary } from "./types";

const NO_PARENT = "none";

export function ParentSection({
  project,
  projects,
}: {
  project: ProjectSummary;
  projects: ProjectSummary[];
}) {
  const id = useId();
  const queryClient = useQueryClient();
  const save = useMutation({
    mutationFn: (parentProjectId: string | null) =>
      setProjectParent({ data: { projectId: project.id, parentProjectId } }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: projectsQueryOptions().queryKey,
      });
      toast.success("Project updated");
    },
  });
  const branches = projects.filter((p) => p.parentProjectId === project.id);
  const items = [
    { value: NO_PARENT, label: "None, it stands alone" },
    ...projects
      .filter((p) => p.id !== project.id && !p.parentProjectId)
      .map((p) => ({ value: p.id, label: p.name })),
  ];
  if (items.length === 1) return null;
  return (
    <Section title="Branches">
      {branches.length > 0 ? (
        <Row
          label="Parent project"
          description={`Its branches: ${branches.map((b) => b.name).join(", ")}. AI assistants working on a branch also read this project's context.`}
        />
      ) : (
        <Row
          field
          label="Part of"
          htmlFor={id}
          description="For a location that belongs to a bigger brand. It keeps its own data, and AI assistants also read the parent's context."
        >
          <Select
            items={items}
            value={project.parentProjectId ?? NO_PARENT}
            onValueChange={(value) => {
              if (value) save.mutate(value === NO_PARENT ? null : value);
            }}
            disabled={save.isPending}
          >
            <SelectTrigger id={id} className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {items.map((item) => (
                <SelectItem key={item.value} value={item.value}>
                  {item.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Row>
      )}
    </Section>
  );
}
