import { useId, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Btn, CopyButton } from "@/client/components/optic";
import {
  LoadError,
  Note,
  Row,
  Section,
} from "@/client/features/settings/optic/layout";
import {
  connectClarity,
  disconnectClarity,
  getCroSetup,
  saveCroSettings,
} from "@/serverFunctions/cro";
import { CRO_PARAM } from "@/shared/cro/sections";
import { MEASUREMENT_ID, trackingScript } from "@/shared/cro/trackingScript";
import { explained } from "./queries";

const setupKey = (projectId: string) => ["cro", "setup", projectId];
const useSetup = (projectId: string) =>
  useQuery({
    queryKey: setupKey(projectId),
    queryFn: () => getCroSetup({ data: { projectId } }),
  });

function useSave<T>(save: (input: T) => Promise<unknown>) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: save,
    // The diagnosis reads these too.
    onSuccess: () => client.invalidateQueries({ queryKey: ["cro"] }),
  });
}

/** Clarity's export token: free behaviour data for the Conversions page. */
export function ClaritySettings({ projectId }: { projectId: string }) {
  const id = useId();
  const [token, setToken] = useState("");
  const setup = useSetup(projectId);
  const connect = useSave(async (value: string) =>
    explained(await connectClarity({ data: { projectId, token: value } })),
  );
  const disconnect = useSave(() => disconnectClarity({ data: { projectId } }));
  const clarity = setup.data?.clarity;
  return (
    <Section
      id="clarity"
      title="Microsoft Clarity"
      description="Dead clicks, angry clicks, scroll depth and errors per page, for the Conversions page. Free."
    >
      {setup.isError ? (
        <LoadError
          error={setup.error}
          fallback="Couldn't load Clarity."
          onRetry={() => void setup.refetch()}
          retrying={setup.isFetching}
        />
      ) : clarity?.connected ? (
        <>
          <Row
            label="Connected"
            description={`Read once a day. Last read ${clarity.syncedDay ?? "never"}.`}
          >
            <Btn
              size="sm"
              pending={disconnect.isPending}
              onClick={() => disconnect.mutate(undefined)}
            >
              Disconnect
            </Btn>
          </Row>
          {clarity.error ? <Note tone="warn">{clarity.error}</Note> : null}
        </>
      ) : (
        <Row
          label="Data export token"
          description="In Clarity, open Settings, then Data Export, and generate a token."
          htmlFor={id}
          field
        >
          <form
            className="flex gap-2"
            onSubmit={(event) => {
              event.preventDefault();
              if (token.trim())
                connect.mutate(token.trim(), { onSuccess: () => setToken("") });
            }}
          >
            <input
              id={id}
              className="o-input min-w-0 flex-1"
              type="password"
              autoComplete="off"
              value={token}
              onChange={(event) => setToken(event.target.value)}
            />
            <Btn
              type="submit"
              pending={connect.isPending}
              disabled={!setup.data || token.trim() === ""}
            >
              Connect
            </Btn>
          </form>
        </Row>
      )}
    </Section>
  );
}

/** The script that tells Analytics which sections, buttons and form fields
 *  lose people. */
export function TrackingScriptSettings({ projectId }: { projectId: string }) {
  const id = useId();
  const [typed, setTyped] = useState<string | null>(null);
  const setup = useSetup(projectId);
  const save = useSave((measurementId: string) =>
    saveCroSettings({ data: { projectId, measurementId } }),
  );
  const saved = setup.data?.measurementId ?? null;
  const value = typed ?? saved ?? "";
  const valid = MEASUREMENT_ID.test(value.trim().toUpperCase());
  const script = saved ? trackingScript(saved) : null;
  return (
    <Section
      id="section-script"
      title="Section and button tracking"
      description="Shows which section people stop at, which buttons they press and the form field they give up on. It sends this to your own Google Analytics, never what people type."
    >
      <Row
        label="Analytics measurement ID"
        description="In Analytics: Admin, Data streams, your website."
        htmlFor={id}
        field
      >
        <form
          className="flex gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            if (valid)
              save.mutate(value.trim().toUpperCase(), {
                onSuccess: () => setTyped(null),
              });
          }}
        >
          <input
            id={id}
            className="o-input min-w-0 flex-1"
            value={value}
            placeholder="G-AB12CD34EF"
            onChange={(event) => setTyped(event.target.value)}
          />
          <Btn
            type="submit"
            pending={save.isPending}
            disabled={!valid || value.trim().toUpperCase() === saved}
          >
            Save
          </Btn>
        </form>
      </Row>
      {script ? (
        <>
          <Row
            label="1. Add the script to every page"
            description="Paste it after your Analytics tag, or as a Custom HTML tag in Tag Manager that fires on all pages."
          >
            <CopyButton
              value={script}
              label="Copy script"
              successMessage="Script copied"
            />
          </Row>
          <Row
            label="2. Register one custom dimension"
            description={`In Analytics: Admin, Custom definitions, Create. Scope: Event. Event parameter: ${CRO_PARAM}. Numbers start from that day.`}
          >
            <CopyButton
              value={CRO_PARAM}
              label="Copy parameter name"
              successMessage="Copied"
            />
          </Row>
        </>
      ) : null}
    </Section>
  );
}
