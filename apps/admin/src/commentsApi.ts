import { MANAGE_COMMENTS, readPermissionError } from "./adminPermissions";

export type CommentStatus = "visible" | "deleted";
export type CommentSearchField = "body" | "username" | "author_id" | "chartset_id";
export type CommentSearch = { field: CommentSearchField; value: string };

export type AdminComment = {
  id: number;
  chartset_id: number;
  body: string;
  author_id: number | null;
  username: string | null;
  avatar_url?: string | null;
  created_at: string;
  status: CommentStatus;
};

export type CommentPage = { items: AdminComment[]; page: number; has_more: boolean };

export async function fetchComments(
  chartsetId: number | undefined, page: number, status: CommentStatus | "all",
  search: CommentSearch | null, signal: AbortSignal, limit = 20,
): Promise<CommentPage> {
  const params = new URLSearchParams({ page: String(page), limit: String(limit) });
  if (status !== "all") params.set("status", status);
  if (search) params.set(search.field, search.value);
  const path = chartsetId === undefined ? "comments" : `chartsets/${chartsetId}/comments`;
  const response = await fetch(`/api/v1/admin/${path}?${params}`, { credentials: "same-origin", signal });
  if (!response.ok) throw await readPermissionError(response, "Unable to load comments.", MANAGE_COMMENTS);
  return response.json();
}

export async function deleteComment(id: number, notes: string) {
  const response = await fetch(`/api/v1/admin/comments/${id}`, {
    method: "DELETE",
    credentials: "same-origin",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ notes }),
  });
  if (response.status === 409) return `Comment #${id} was already deleted.`;
  if (response.status === 404) return `Comment #${id} no longer exists.`;
  if (!response.ok) throw await readPermissionError(response, "Unable to delete comment.", MANAGE_COMMENTS);
  return `Comment #${id} deleted.`;
}
