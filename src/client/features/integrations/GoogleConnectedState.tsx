import { Btn } from "@/client/components/optic";

export function GoogleConnectedState({
  property,
  detail,
  extraProperties = [],
  email,
  onChange,
  onDisconnect,
  disconnecting,
  canManage,
  canManageAccounts,
  disabled,
}: {
  property: string;
  detail?: string | null;
  extraProperties?: string[];
  email?: string | null;
  onChange: () => void;
  onDisconnect: () => void;
  disconnecting: boolean;
  canManage: boolean;
  canManageAccounts: boolean;
  disabled: boolean;
}) {
  return (
    <>
      <div className="o-ws-gcard-prop">
        <p className="o-ws-gcard-prop-name">{property || detail}</p>
        {detail || email ? (
          <p className="o-ws-gcard-prop-meta">
            {detail ? <span>{detail}</span> : null}
            {email ? <span>{email}</span> : null}
          </p>
        ) : null}
        {extraProperties.length > 0 ? (
          <p className="o-ws-gcard-prop-meta">
            <span>Also included: {extraProperties.join(", ")}</span>
          </p>
        ) : null}
      </div>
      {canManage || canManageAccounts ? (
        <fieldset
          disabled={disconnecting || disabled}
          className="o-ws-gcard-actions"
        >
          {canManage ? (
            <Btn
              variant="quiet"
              size="sm"
              className="o-ws-quiet-danger"
              pending={disconnecting}
              onClick={onDisconnect}
            >
              Disconnect project
            </Btn>
          ) : null}
          <Btn size="sm" onClick={onChange}>
            {canManage
              ? "Change properties or account"
              : "Manage Google accounts"}
          </Btn>
        </fieldset>
      ) : null}
    </>
  );
}
