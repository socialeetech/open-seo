import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Btn, Panel, PanelHead } from "@/client/components/optic";
import { addCroRivals, removeCroRival } from "@/serverFunctions/cro";
import { int } from "@/shared/cro/stats";
import { SIGNAL_LABEL, SIGNALS, type PageRead } from "@/shared/cro/types";
import { explained, type PageResult } from "./queries";

const price = (read: PageRead) =>
  read.price !== null
    ? `${read.currency ?? ""} ${int(read.price)}`.trim()
    : read.pricesSeen.length > 0
      ? `${read.pricesSeen.slice(0, 2).join(", ")} on page`
      : "Not shown";

const host = (url: string) => new URL(url).hostname.replace(/^www\./, "");

const ROWS: Array<{ label: string; cell: (read: PageRead) => string }> = [
  { label: "Price", cell: price },
  {
    label: "In stock",
    cell: (r) => (r.inStock === null ? "-" : r.inStock ? "Yes" : "No"),
  },
  {
    label: "Reviews",
    cell: (r) =>
      r.reviews === null
        ? "-"
        : `${int(r.reviews)}${r.rating ? ` (${r.rating})` : ""}`,
  },
  { label: "Main button", cell: (r) => r.buttons[0] ?? "-" },
  {
    label: "Form fields",
    cell: (r) => (r.formFields === null ? "-" : String(r.formFields)),
  },
];

/** Our page next to the ones buyers compare it with. */
export function RivalsPanel({
  projectId,
  page,
  data,
}: {
  projectId: string;
  page: string;
  data: PageResult;
}) {
  const client = useQueryClient();
  const [typed, setTyped] = useState("");
  const refresh = () =>
    client.invalidateQueries({ queryKey: ["cro", "page", projectId] });
  const add = useMutation({
    mutationFn: async (urls: string[]) =>
      explained(await addCroRivals({ data: { projectId, page, urls } })),
    onSuccess: async () => {
      setTyped("");
      await refresh();
    },
  });
  const remove = useMutation({
    mutationFn: (id: string) => removeCroRival({ data: { projectId, id } }),
    onSuccess: refresh,
  });
  const read = data.rivals.flatMap((r) =>
    r.offer ? [{ ...r, offer: r.offer }] : [],
  );
  const failed = data.rivals.filter((r) => !r.offer);
  const own = data.live.ok ? data.live.read : null;
  const shown = SIGNALS.filter(
    (s) =>
      own?.signals.includes(s) || read.some((r) => r.offer.signals.includes(s)),
  );

  return (
    <Panel labelledBy="cro-rivals">
      <PanelHead
        id="cro-rivals"
        title="Offer vs rivals"
        count={data.rivals.length}
        actions={
          data.rivals.length > 0 ? (
            <Btn
              size="sm"
              variant="quiet"
              pending={add.isPending}
              onClick={() => add.mutate(data.rivals.map((r) => r.url))}
            >
              Read again
            </Btn>
          ) : null
        }
      />
      <div className="grid gap-4 px-[var(--o-pad)] pb-[var(--o-pad)] text-[13px]">
        <form
          className="flex flex-wrap gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            if (typed.trim()) add.mutate([typed.trim()]);
          }}
        >
          <input
            className="o-input min-w-[200px] flex-1"
            type="url"
            value={typed}
            onChange={(event) => setTyped(event.target.value)}
            placeholder="https://rival.com/the-same-product"
            aria-label="Rival page address"
          />
          <Btn
            type="submit"
            pending={add.isPending}
            disabled={typed.trim() === ""}
          >
            Compare
          </Btn>
        </form>
        {data.suggestions.length > 0 ? (
          <div className="grid gap-1">
            <b className="font-medium">They rank next to this page</b>
            {data.suggestions.map((s) => (
              <div key={s.url} className="flex items-center gap-2">
                <span className="min-w-0 truncate" title={s.url}>
                  {host(s.url)}: {s.title}
                </span>
                <Btn
                  size="sm"
                  variant="quiet"
                  disabled={add.isPending}
                  onClick={() => add.mutate([s.url])}
                >
                  Compare
                </Btn>
              </div>
            ))}
          </div>
        ) : null}
        {read.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[560px]">
              <thead className="text-left text-[12px] text-[var(--o-ink-2)]">
                <tr>
                  <th className="py-2 pr-3 font-medium" />
                  <th className="py-2 pr-3 font-medium">You</th>
                  {read.map((r) => (
                    <th key={r.id} className="py-2 pr-3 font-medium">
                      <a
                        href={r.url}
                        target="_blank"
                        rel="noreferrer"
                        className="underline"
                      >
                        {host(r.url)}
                      </a>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {ROWS.map((row) => (
                  <tr key={row.label}>
                    <th className="max-w-[150px] py-1.5 pr-3 text-left font-normal text-[var(--o-ink-2)]">
                      {row.label}
                    </th>
                    <td className="py-1.5 pr-3">{own ? row.cell(own) : "-"}</td>
                    {read.map((r) => (
                      <td key={r.id} className="py-1.5 pr-3">
                        {row.cell(r.offer)}
                      </td>
                    ))}
                  </tr>
                ))}
                {shown.map((signal) => (
                  <tr key={signal}>
                    <th className="max-w-[150px] py-1.5 pr-3 text-left font-normal text-[var(--o-ink-2)]">
                      Shows {SIGNAL_LABEL[signal]}
                    </th>
                    <td className="py-1.5 pr-3">
                      {own?.signals.includes(signal) ? "Yes" : "No"}
                    </td>
                    {read.map((r) => (
                      <td key={r.id} className="py-1.5 pr-3">
                        {r.offer.signals.includes(signal) ? "Yes" : "No"}
                      </td>
                    ))}
                  </tr>
                ))}
                <tr>
                  <th />
                  <td />
                  {read.map((r) => (
                    <td key={r.id} className="py-1.5 pr-3">
                      <Btn
                        size="sm"
                        variant="quiet"
                        disabled={remove.isPending}
                        onClick={() => remove.mutate(r.id)}
                      >
                        Remove
                      </Btn>
                    </td>
                  ))}
                </tr>
              </tbody>
            </table>
          </div>
        ) : (
          <p className="text-[var(--o-ink-2)]">
            Add the two or three pages a buyer would compare this one with. We
            read their price, delivery, returns, proof and form.
          </p>
        )}
        {failed.map((r) => (
          <div key={r.id} className="flex flex-wrap items-center gap-2">
            <span className="min-w-0">
              {host(r.url)} couldn&rsquo;t be read. {r.error}
            </span>
            <Btn
              size="sm"
              variant="quiet"
              disabled={remove.isPending}
              onClick={() => remove.mutate(r.id)}
            >
              Remove
            </Btn>
          </div>
        ))}
      </div>
    </Panel>
  );
}
