import { useRef, useState, type SyntheticEvent, type ReactNode } from "react";
import { useCreateToken, useEndLogin, useLogins, useRevokeToken, useTokens } from "../api/queries";
import type { ApiToken } from "../api/types";
import { useIsAdmin } from "../auth/session";
import { ErrorNotice, Field, ReadOnlyHint, Spinner } from "../components/ui";
import { t } from "../i18n";
import { formatDateTime, formatRelative } from "../lib/format";

type Scope = ApiToken["scopes"][number];
const SCOPES: readonly Scope[] = ["read", "write", "admin"];
const HOUR_MS = 60 * 60 * 1000;
/** How long a new token lasts; a temporary one is deleted by the server once it has ended. */
const LIFETIMES = {
  hour: HOUR_MS,
  day: 24 * HOUR_MS,
  week: 7 * 24 * HOUR_MS,
  month: 30 * 24 * HOUR_MS,
  year: 365 * 24 * HOUR_MS,
  never: null,
} as const;
type Lifetime = keyof typeof LIFETIMES;

function CreateToken(): ReactNode {
  const create = useCreateToken();
  const tokenRef = useRef<HTMLElement>(null);
  const [copied, setCopied] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [lifetime, setLifetime] = useState<Lifetime>("day");

  /**
   * The clipboard exists only in secure contexts (HTTPS or localhost); over plain HTTP on the LAN
   * the token is selected for a manual copy instead. Either way the user is told what happened.
   */
  async function copyToken(token: string): Promise<void> {
    if (window.isSecureContext && "clipboard" in navigator) {
      try {
        await navigator.clipboard.writeText(token);
        setCopied(t.admin.tokens.copied);
        return;
      } catch {
        // Refused by the browser: fall through to selecting it for a manual copy.
      }
    }
    const code = tokenRef.current;
    if (code !== null) {
      window.getSelection()?.selectAllChildren(code);
    }
    setCopied(t.admin.tokens.copyUnavailable);
  }
  const [scopes, setScopes] = useState<Scope[]>(["read"]);

  const submit = (event: SyntheticEvent): void => {
    event.preventDefault();
    const ms = LIFETIMES[lifetime];
    const expires_at = ms === null ? null : new Date(Date.now() + ms).toISOString();
    create.mutate(
      { name: name.trim(), scopes, expires_at },
      {
        onSuccess: () => {
          setName("");
        },
      },
    );
  };

  const toggle = (scope: Scope, on: boolean): void => {
    setScopes((current) => (on ? [...current, scope] : current.filter((s) => s !== scope)));
  };

  return (
    <section className="card" aria-labelledby="new-token-title">
      <h2 id="new-token-title">{t.admin.tokens.newToken}</h2>
      <form onSubmit={submit} className="stack">
        <Field label={t.admin.tokens.name} hint={t.admin.tokens.nameHint}>
          {(id, hint) => (
            <input
              id={id}
              aria-describedby={hint}
              required
              maxLength={80}
              value={name}
              onChange={(e) => {
                setName(e.target.value);
              }}
            />
          )}
        </Field>
        <Field label={t.admin.tokens.lifetime} hint={t.admin.tokens.lifetimeHint}>
          {(id, hint) => (
            <select
              id={id}
              aria-describedby={hint}
              value={lifetime}
              onChange={(e) => {
                setLifetime(e.target.value as Lifetime);
              }}
            >
              {Object.keys(LIFETIMES).map((key) => (
                <option key={key} value={key}>
                  {t.admin.tokens.lifetimes[key as Lifetime]}
                </option>
              ))}
            </select>
          )}
        </Field>
        <fieldset className="inline">
          <legend>{t.admin.tokens.scopes}</legend>
          {SCOPES.map((scope) => (
            <label key={scope} className="checkbox">
              <input
                type="checkbox"
                checked={scopes.includes(scope)}
                onChange={(e) => {
                  toggle(scope, e.target.checked);
                }}
              />
              {t.admin.tokens.scopeNames[scope]}
            </label>
          ))}
        </fieldset>
        <ErrorNotice error={create.error} />
        <div className="actions">
          <button
            type="submit"
            className="button primary"
            disabled={create.isPending || scopes.length === 0}
          >
            {t.admin.tokens.create}
          </button>
        </div>
      </form>
      {create.data === undefined ? null : (
        <div className="notice token-value" role="status">
          <p>
            {t.admin.tokens.copyNow} <strong>{t.admin.tokens.onlyOnce}</strong>
            {t.admin.tokens.copyNowEnd}
          </p>
          {copied === null ? null : <p>{copied}</p>}
          <code className="mono" ref={tokenRef}>
            {create.data.token}
          </code>
          <div className="actions">
            <button
              type="button"
              className="button"
              onClick={() => {
                void copyToken(create.data.token);
              }}
            >
              {t.admin.tokens.copy}
            </button>
            <button
              type="button"
              className="button"
              onClick={() => {
                create.reset();
                setCopied(null);
              }}
            >
              {t.admin.tokens.done}
            </button>
          </div>
        </div>
      )}
    </section>
  );
}

/** API tokens are the admin's: readers see only a hint, and nothing is fetched. */
export function TokensPage(): ReactNode {
  const admin = useIsAdmin();
  return (
    <section aria-labelledby="tokens-title">
      <div className="page-header">
        <h1 id="tokens-title">{t.admin.tokens.title}</h1>
      </div>
      {admin ? (
        <>
          <TokenList />
          <LoginList />
        </>
      ) : (
        <ReadOnlyHint>{t.admin.tokens.adminOnly}</ReadOnlyHint>
      )}
    </section>
  );
}

function TokenList(): ReactNode {
  const tokens = useTokens();
  const revoke = useRevokeToken();

  return (
    <>
      <CreateToken />
      <ErrorNotice error={tokens.error ?? revoke.error} />
      {tokens.data === undefined ? (
        <Spinner />
      ) : (
        <div className="table-scroll card">
          <table>
            <caption className="visually-hidden">{t.admin.tokens.title}</caption>
            <thead>
              <tr>
                <th scope="col">{t.admin.tokens.name}</th>
                <th scope="col">{t.admin.tokens.scopes}</th>
                <th scope="col">{t.admin.tokens.created}</th>
                <th scope="col">{t.admin.tokens.lastUsed}</th>
                <th scope="col">{t.admin.tokens.expires}</th>
                <th scope="col">
                  <span className="visually-hidden">{t.admin.tokens.actions}</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {tokens.data.length === 0 ? (
                <tr>
                  <td colSpan={6} className="muted empty">
                    {t.admin.tokens.none}
                  </td>
                </tr>
              ) : null}
              {tokens.data.map((token) => (
                <tr key={token.id}>
                  <td>{token.name}</td>
                  <td>
                    {token.scopes.map((scope) => t.admin.tokens.scopeNames[scope]).join(", ")}
                  </td>
                  <td>{formatDateTime(token.created_at)}</td>
                  <td>{formatRelative(token.last_used_at)}</td>
                  <td>
                    {token.expires_at === null
                      ? t.admin.tokens.lifetimes.never
                      : formatDateTime(token.expires_at)}
                  </td>
                  <td>
                    <button
                      type="button"
                      className="button danger"
                      onClick={() => {
                        if (window.confirm(t.admin.tokens.revokeConfirm(token.name))) {
                          revoke.mutate(token.id);
                        }
                      }}
                    >
                      {t.admin.tokens.revoke}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}

/** Token logins of clients without cookies (another web UI, the Android app): ended by hand here. */
function LoginList(): ReactNode {
  const logins = useLogins();
  const end = useEndLogin();
  return (
    <section className="card" aria-labelledby="logins-title">
      <h2 id="logins-title">{t.admin.tokens.logins}</h2>
      <p className="muted">{t.admin.tokens.loginsHint}</p>
      <ErrorNotice error={logins.error ?? end.error} />
      {logins.data === undefined ? (
        <Spinner />
      ) : (
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th scope="col">{t.admin.tokens.name}</th>
                <th scope="col">{t.admin.tokens.role}</th>
                <th scope="col">{t.admin.tokens.created}</th>
                <th scope="col">{t.admin.tokens.lastUsed}</th>
                <th scope="col">{t.admin.tokens.expires}</th>
                <th scope="col">
                  <span className="visually-hidden">{t.admin.tokens.actions}</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {logins.data.length === 0 ? (
                <tr>
                  <td colSpan={6} className="muted empty">
                    {t.admin.tokens.noLogins}
                  </td>
                </tr>
              ) : null}
              {logins.data.map((login) => (
                <tr key={login.id}>
                  <td>{login.name}</td>
                  <td>{t.admin.tokens.roleNames[login.role]}</td>
                  <td>{formatDateTime(login.created_at)}</td>
                  <td>{formatRelative(login.last_used_at)}</td>
                  <td>{formatDateTime(login.expires_at)}</td>
                  <td>
                    <button
                      type="button"
                      className="button danger"
                      onClick={() => {
                        if (window.confirm(t.admin.tokens.endConfirm(login.name))) {
                          end.mutate(login.id);
                        }
                      }}
                    >
                      {t.admin.tokens.end}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
