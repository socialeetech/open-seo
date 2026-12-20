import {
  GoogleExtraPicker,
  type ExtraOption,
} from "@/client/features/integrations/GoogleExtraPicker";
import { accountStatus } from "@/client/features/integrations/GoogleAccounts";
import type {
  GooglePickerAccount,
  GooglePickerSelection,
  PropertyGroup,
  PropertyOption,
} from "@/client/features/integrations/GooglePropertyPicker";

const GSC_SETUP_GUIDE_URL =
  "https://openseo.so/blogs/google-search-console-setup";

const extraKey = (option: GooglePickerSelection) =>
  `${option.accountId}\u0000${option.propertyId}`;

/** The "Also include" checklist: every selectable property but the main one. */
export function PickerExtras({
  show,
  groups,
  options,
  selected,
  extras,
  max,
  onChange,
}: {
  groups: PropertyGroup[];
  options: PropertyOption[];
  selected: PropertyOption | null;
  show: boolean;
  extras?: GooglePickerSelection[];
  max: number;
  onChange?: (next: GooglePickerSelection[]) => void;
}) {
  if (!show || !extras || !onChange) return null;
  const extraOptions: ExtraOption[] = options
    .filter((option) => option.selectable && option !== selected)
    .map((option) => ({
      key: extraKey(option),
      group: groups.find((g) => g.accountId === option.accountId)?.label ?? "",
      name: option.name,
      detail: option.detail,
    }));
  return (
    <GoogleExtraPicker
      options={extraOptions}
      chosen={extras.map(extraKey)}
      max={max}
      hint="Counted together with the main one on the dashboard's month on month. Everything else reads the main one."
      onChange={(keys) =>
        onChange(
          options
            .filter((option) => keys.includes(extraKey(option)))
            .map((option) => ({
              accountId: option.accountId,
              propertyId: option.propertyId,
            })),
        )
      }
    />
  );
}

export function SetupGuideNote({
  provider,
  show,
  accounts,
}: {
  provider: "gsc" | "ga4";
  show: boolean;
  accounts: GooglePickerAccount[];
}) {
  if (
    provider !== "gsc" ||
    !show ||
    !accounts.some((account) => accountStatus(account, provider) !== null)
  )
    return null;
  return (
    <p className="text-xs text-muted-foreground">
      Having trouble?{" "}
      <a
        href={GSC_SETUP_GUIDE_URL}
        target="_blank"
        rel="noopener noreferrer"
        className="o-ws-link"
      >
        Setup guide ↗
      </a>
    </p>
  );
}
