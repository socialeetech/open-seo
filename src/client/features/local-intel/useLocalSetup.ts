import {
  queryOptions,
  useMutation,
  useQueryClient,
} from "@tanstack/react-query";
import {
  deleteLocalCitation,
  getLocalSetup,
  saveLocalCitation,
  saveLocalSettings,
} from "@/serverFunctions/local-setup";
import type { CitationStatus } from "@/shared/local-intel/citations";

export const localSetupQuery = (projectId: string, trackerId: string) =>
  queryOptions({
    queryKey: ["localIntel", projectId, trackerId, "setup"],
    queryFn: () => getLocalSetup({ data: { projectId, trackerId } }),
    staleTime: 60_000,
    retry: false,
  });

export type SettingsForm = {
  businessType: string | null;
  phone: string | null;
  website: string | null;
  serviceAreas: string[];
};

export type CitationForm = {
  directory: string;
  status: CitationStatus;
  listingUrl: string | null;
  nameShown: string | null;
  addressShown: string | null;
  phoneShown: string | null;
  notes: string | null;
};

/** Saving what the team knows by hand. Each save refreshes the screens that use it. */
export function useLocalSetupActions(projectId: string, trackerId: string) {
  const queryClient = useQueryClient();
  const refresh = () =>
    queryClient.invalidateQueries({
      queryKey: localSetupQuery(projectId, trackerId).queryKey,
    });
  const saveSettings = useMutation({
    mutationFn: (form: SettingsForm) =>
      saveLocalSettings({ data: { projectId, trackerId, ...form } }),
    onSuccess: refresh,
  });
  const saveCitation = useMutation({
    mutationFn: (form: CitationForm) =>
      saveLocalCitation({ data: { projectId, trackerId, ...form } }),
    onSuccess: refresh,
  });
  const deleteCitation = useMutation({
    mutationFn: (directory: string) =>
      deleteLocalCitation({ data: { projectId, trackerId, directory } }),
    onSuccess: refresh,
  });
  return { saveSettings, saveCitation, deleteCitation };
}
