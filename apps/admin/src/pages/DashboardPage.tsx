import { useEffect, useState, type ReactNode } from "react";
import { Link, useOutletContext } from "react-router";
import type { AdminPageContext } from "../adminContext";
import type { BrowserProfileContext } from "../auth/AdminAccessGate";
import { MANAGE_COMMENTS, hasActionPrivilege } from "../adminPermissions";
import { getAdminRefreshVersion } from "../adminRefresh";
import { fetchChartsets } from "../chartsetApi";
import { fetchTopPlayers, formatLeaderboardScore } from "../chartLeaderboardApi";
import { fetchComments } from "../commentsApi";
import { fetchActionLogs } from "../actionLogsApi";
import { formatLogTime } from "../adminLogsApi";
import { formatRelativeTime } from "../relativeTime";
import { ActionLogTag, ChartsetStatusTag } from "../Tags";

const available = "/chartsets?is_removed=false";

async function loadUsers(signal: AbortSignal): Promise<{ total: number }> {
  const response = await fetch("/api/v1/admin/users?limit=1", { credentials: "same-origin", signal });
  if (!response.ok) throw new Error("Unable to load users.");
  return response.json();
}

function loadChartsets(status?: "pending" | "ranked") {
  const params = new URLSearchParams({ is_removed: "false", limit: status ? "1" : "5", sort: "created_at", order: "desc" });
  if (status) params.set("status", status);
  return (signal: AbortSignal) => fetchChartsets(params, signal);
}

const loadRecent = loadChartsets();
const loadPending = loadChartsets("pending");
const loadRanked = loadChartsets("ranked");
const loadComments = (signal: AbortSignal) => fetchComments(undefined, 1, "visible", null, signal, 5);
const loadActivity = (signal: AbortSignal) => fetchActionLogs(1, "created_at:desc", null, signal, 5);

type Result<T> = { data?: T; failed?: boolean };

function useDashboardQuery<T>(load: ((signal: AbortSignal) => Promise<T>) | null, version: number) {
  const [result, setResult] = useState<Result<T>>({});
  useEffect(() => {
    setResult({});
    if (!load) return;
    const controller = new AbortController();
    const { signal } = controller;
    load(signal).then(data => {
      if (!signal.aborted) setResult({ data });
    }).catch(() => {
      if (!signal.aborted) setResult({ failed: true });
    });
    return () => controller.abort();
  }, [load, version]);
  return result;
}

const icons = {
  users: <><circle cx="9" cy="8" r="3.5" /><path d="M2 20v-1a6 5 0 0 1 6-5h2a6 5 0 0 1 6 5v1M16 5a3.5 3.5 0 0 1 0 6.5M18 14.5q4 1 4 5" /></>,
  chartsets: <><path d="M8 17V6l13-3v11M8 10l13-3" /><ellipse cx="5" cy="18" rx="3" ry="2.5" /><ellipse cx="18" cy="15" rx="3" ry="2.5" /></>,
  pending: <><circle cx="12" cy="12" r="9.5" /><path d="M12 6v6l4 2" /></>,
  ranked: <path d="M7 3h10v6a5 5 0 0 1-10 0zM7 5H2q0 7 6 7M17 5h5q0 7-6 7M12 14v4m-4 3h8m-6-3h4l2 3H8z" />,
};

function Metric({ icon, label, to, result }: {
  icon: keyof typeof icons; label: string; to: string; result: Result<{ total: number }>;
}) {
  return <Link className={`dashboard-metric dashboard-metric--${icon}`} to={to}>
    <svg viewBox="0 0 24 24" aria-hidden="true">{icons[icon]}</svg>
    <span>{label}</span>
    {result.failed ? <small role="alert">Unavailable</small>
      : <strong aria-busy={!result.data}>{result.data?.total.toLocaleString("en-US") ?? "…"}</strong>}
  </Link>;
}

function Recent<T extends { id: number }>({ title, to, result, children }: {
  title: string; to: string; result: Result<{ items: T[] }>; children: (item: T) => ReactNode;
}) {
  return <section aria-label={title}>
    <header><h2>{title}</h2><Link to={to} aria-label={`View all ${title.toLowerCase()}`}>View all <span aria-hidden="true">→</span></Link></header>
    {result.failed ? <p role="alert">Unable to load {title.toLowerCase()}.</p>
      : !result.data ? <p role="status">Loading...</p>
      : !result.data.items.length ? <p>No {title.toLowerCase()}.</p>
      : <ul>{result.data.items.map(item => <li key={item.id}>{children(item)}</li>)}</ul>}
  </section>;
}

function Timestamp({ value }: { value: string }) {
  return <time dateTime={value} title={formatLogTime(value)}>{formatRelativeTime(value)}</time>;
}

function UserRankings({ version, canViewUsers }: { version: number; canViewUsers: boolean }) {
  const { data, failed } = useDashboardQuery(fetchTopPlayers, version);
  return <section className="dashboard-ranks" aria-label="Global SR rankings">
    <header><h2>User rankings</h2><span>Global SR · Top 5</span></header>
    {failed ? <p role="alert">Unable to load user rankings.</p>
      : !data ? <p role="status">Loading rankings...</p>
      : !data.items.length ? <p>No ranked players yet.</p>
      : <ol>{data.items.map(player => {
        const name = player.username || `User #${player.user_id}`;
        return <li key={player.user_id}>
          <span className="dashboard-ranks__position" data-rank={player.rank}>#{player.rank}</span>
          <span className="chart-leaderboard__avatar" aria-hidden="true">
            {name.charAt(0)}
            {player.avatar_url && <img src={player.avatar_url} alt="" loading="lazy"
              onError={event => { event.currentTarget.style.display = "none"; }} />}
          </span>
          <div className="dashboard-ranks__player">
            <strong title={name}>{canViewUsers && player.username
              ? <Link to={`/users/${player.user_id}`}>{name}</Link> : name}</strong>
            {player.country_code && <small>{player.country_code}</small>}
          </div>
          <span className="dashboard-ranks__score">{formatLeaderboardScore(player.sr_total, 2)} SR</span>
        </li>;
      })}</ol>}
  </section>;
}

export default function DashboardPage() {
  const { refresh, profile, profileError } = useOutletContext<AdminPageContext & Pick<BrowserProfileContext, "profile" | "profileError">>();
  const canViewUsers = hasActionPrivilege(profile, 1);
  const canViewCharts = hasActionPrivilege(profile, 4);
  const canViewComments = hasActionPrivilege(profile, MANAGE_COMMENTS);
  const canViewLogs = hasActionPrivilege(profile, 16);
  const chartVersion = getAdminRefreshVersion(refresh, "chartset-list");
  const users = useDashboardQuery(canViewUsers ? loadUsers : null, getAdminRefreshVersion(refresh, "user-list"));
  const chartsets = useDashboardQuery(canViewCharts ? loadRecent : null, chartVersion);
  const pending = useDashboardQuery(canViewCharts ? loadPending : null, chartVersion);
  const ranked = useDashboardQuery(canViewCharts ? loadRanked : null, chartVersion);
  const comments = useDashboardQuery(canViewComments ? loadComments : null, 0);
  const activity = useDashboardQuery(canViewLogs ? loadActivity : null, getAdminRefreshVersion(refresh, "action-logs"));

  if (!profile) return <p role="status">{profileError ? "Unable to load dashboard permissions." : "Loading dashboard..."}</p>;

  return <div className="admin-dashboard">
    {(canViewUsers || canViewCharts) && <div className="dashboard-metrics">
      {canViewUsers && <Metric icon="users" label="Total users" to="/users" result={users} />}
      {canViewCharts && <>
        <Metric icon="chartsets" label="Total chartsets" to={available} result={chartsets} />
        <Metric icon="pending" label="Pending" to={`${available}&status=pending`} result={pending} />
        <Metric icon="ranked" label="Ranked" to={`${available}&status=ranked`} result={ranked} />
      </>}
    </div>}
    {canViewCharts && <Recent title="Recent chartsets" to={available} result={chartsets}>
      {chart => <Link className="dashboard-chart" to={`/chartsets/${chart.id}`}>
        {chart.preview_cover_url && <img src={chart.preview_cover_url} alt="" onError={event => { event.currentTarget.hidden = true; }} />}
        <ChartsetStatusTag status={chart.status} />
        <strong title={chart.title ?? undefined}>{chart.title || `Chartset #${chart.id}`}</strong>
        <span>{chart.artist || "Unknown artist"}</span>
      </Link>}
    </Recent>}
    <div className="dashboard-feeds">
      <UserRankings version={getAdminRefreshVersion(refresh, "user-ranks")} canViewUsers={canViewUsers} />
      {canViewComments && <Recent title="Recent comments" to="/comments" result={comments}>
        {comment => <>
          <div><strong>{comment.username || "Deleted user"}</strong>
            {canViewCharts ? <Link to={`/chartsets/${comment.chartset_id}`}>#{comment.chartset_id}</Link>
              : <span>#{comment.chartset_id}</span>}
            <Timestamp value={comment.created_at} />
          </div>
          <span dir="auto" title={comment.body}>{comment.body}</span>
        </>}
      </Recent>}
      {canViewLogs && <Recent title="Admin activity" to="/logs" result={activity}>
        {log => <>
          <div><ActionLogTag action={log.action} /><Timestamp value={log.created_at} /></div>
          <span>{log.actor_username || "Unknown"}{log.target_username && ` → ${log.target_username}`}</span>
        </>}
      </Recent>}
    </div>
  </div>;
}
