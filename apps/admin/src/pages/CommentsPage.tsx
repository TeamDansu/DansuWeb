import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { Link } from "react-router";
import AdminButton from "../AdminButton";
import Pagination from "../Pagination";
import { formatPermissionError } from "../Tags";
import { formatLogTime } from "../adminLogsApi";
import { deleteComment, fetchComments, type AdminComment, type CommentPage,
  type CommentSearch, type CommentSearchField, type CommentStatus } from "../commentsApi";

function DeleteCommentDialog({ comment, onCancel, onDeleted }: {
  comment: AdminComment;
  onCancel: () => void;
  onDeleted: (message: string) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ReactNode>(null);

  useEffect(() => {
    const element = dialog.current;
    if (!element) return;
    element.showModal();
    return () => element.close();
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !notes.trim()) return;
    setBusy(true);
    setError(null);
    try {
      onDeleted(await deleteComment(comment.id, notes.trim()));
    } catch (cause) {
      setError(formatPermissionError(cause, "Unable to delete comment."));
      setBusy(false);
    }
  }

  return <dialog ref={dialog} className="admin-comments__dialog" aria-labelledby="delete-comment-title"
    onCancel={event => { event.preventDefault(); if (!busy) onCancel(); }}>
    <form onSubmit={submit}>
      <h2 id="delete-comment-title">Delete comment #{comment.id}?</h2>
      <p>{comment.username || "Unknown author"} · Chartset #{comment.chartset_id}</p>
      <blockquote className="admin-comments__body" dir="auto">{comment.body}</blockquote>
      <label className="admin-user-actions__notes">
        Delete reason
        <textarea required maxLength={2000} value={notes} disabled={busy}
          placeholder="Recorded in the admin action log" onChange={event => setNotes(event.target.value)} />
      </label>
      {error && <div role="alert">{error}</div>}
      <div className="admin-comments__buttons">
        <button type="button" className="admin-logs__toggle" disabled={busy} onClick={onCancel}>Cancel</button>
        <AdminButton type="submit" size="small" tone="danger" disabled={busy || !notes.trim()}>
          {busy ? "Deleting..." : "Delete comment"}
        </AdminButton>
      </div>
    </form>
  </dialog>;
}

export default function CommentsPage({ chartsetId }: { chartsetId?: number }) {
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState<CommentStatus | "all">("all");
  const [field, setField] = useState<CommentSearchField>("body");
  const [text, setText] = useState("");
  const [search, setSearch] = useState<CommentSearch | null>(null);
  const [result, setResult] = useState<CommentPage | null>(null);
  const [error, setError] = useState<ReactNode>(null);
  const [target, setTarget] = useState<AdminComment | null>(null);
  const [message, setMessage] = useState("");
  const [revision, setRevision] = useState(0);
  const numeric = field === "author_id" || field === "chartset_id";
  const scoped = chartsetId !== undefined;

  useEffect(() => {
    const controller = new AbortController();
    setResult(null);
    setError(null);
    async function load() {
      try {
        const data = await fetchComments(chartsetId, page, status, search, controller.signal);
        if (controller.signal.aborted) return;
        if (page > 1 && !data.items.length) { setPage(page - 1); return; }
        setResult(data);
      } catch (cause) {
        if (!controller.signal.aborted) setError(formatPermissionError(cause, "Unable to load comments."));
      }
    }
    void load();
    return () => controller.abort();
  }, [chartsetId, page, status, search, revision]);

  function submitSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSearch(text.trim() ? { field, value: text.trim() } : null);
    setPage(1);
    setMessage("");
  }

  return <section className={scoped ? "admin-comments" : "admin-comments admin-users"}
    aria-label="Comments" aria-busy={!result && !error}>
    <div className="admin-comments__toolbar">
      {!scoped && <form className="admin-users__search" onSubmit={submitSearch}>
        <select aria-label="Search comment field" value={field}
          onChange={event => {
            setField(event.target.value as CommentSearchField);
            setText("");
            if (search) { setSearch(null); setPage(1); }
          }}>
          <option value="body">Comment</option>
          <option value="username">Username</option>
          <option value="author_id">Author ID</option>
          <option value="chartset_id">Chartset ID</option>
        </select>
        <input type="search" aria-label="Search comments" placeholder="Search comments"
          inputMode={numeric ? "numeric" : "text"} pattern={numeric ? "[1-9][0-9]*" : undefined}
          maxLength={numeric ? 19 : field === "username" ? 64 : 1000}
          value={text} onChange={event => setText(event.target.value)} />
        <button type="submit">Search</button>
      </form>}
      <select className="admin-users__status-filter" aria-label="Filter comments by status" value={status}
        onChange={event => { setStatus(event.target.value as typeof status); setPage(1); setMessage(""); }}>
        <option value="all">All statuses</option>
        <option value="visible">Visible</option>
        <option value="deleted">Deleted</option>
      </select>
      <button className="admin-logs__toggle" type="button" disabled={!result && !error}
        onClick={() => { setRevision(value => value + 1); setMessage(""); }}>Refresh</button>
    </div>
    {message && <p className="admin-comments__notice" role="status">{message}</p>}
    {error ? <div className="admin-users__message" role="alert">{error}</div>
      : !result ? <p className="admin-users__message" role="status">Loading comments...</p>
      : !result.items.length ? <p className="admin-users__message">No comments found.</p>
      : <ul className="admin-comments__list admin-users__table-wrap">
        {result.items.map(comment => <li key={comment.id}>
          <span className="admin-users__avatar" aria-hidden="true">
            {comment.avatar_url ? <img src={comment.avatar_url} alt="" loading="lazy" /> : comment.username?.[0] || "?"}
          </span>
          <div className="admin-comments__content">
            <div className="admin-comments__meta">
              {comment.author_id === null ? <span>Deleted user</span>
                : <Link to={`/users/${comment.author_id}`}>{comment.username || "Unknown"} · #{comment.author_id}</Link>}
              {!scoped && <Link to={`/chartsets/${comment.chartset_id}`}>Chartset #{comment.chartset_id}</Link>}
              <span>Comment #{comment.id}</span>
              <time dateTime={comment.created_at}>{formatLogTime(comment.created_at)}</time>
              <span className={comment.status === "deleted" ? "admin-users__status--banned" : "admin-users__status--active"}>
                {comment.status}
              </span>
            </div>
            <p className="admin-comments__body" dir="auto">{comment.body}</p>
          </div>
          {comment.status === "visible" && <button className="admin-logs__toggle admin-comments__delete"
            type="button" aria-label={`Delete comment ${comment.id}`} onClick={() => setTarget(comment)}>Delete</button>}
        </li>)}
      </ul>}
    {result && (page > 1 || result.has_more) && <Pagination label="Comment pages" page={page}
      hasMore={result.has_more} loading={false} onPageChange={value => { setPage(value); setMessage(""); }} />}
    {target && <DeleteCommentDialog comment={target} onCancel={() => setTarget(null)}
      onDeleted={notice => { setTarget(null); setMessage(notice); setRevision(value => value + 1); }} />}
  </section>;
}
