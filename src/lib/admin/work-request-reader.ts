// Share only concurrent reads made in the same browser session.
type RequestPath = "/api/admin/service-requests" | "/api/admin/rental-requests";
const requests = new Map<RequestPath, { session: string; promise: Promise<Response> }>();

export function readWorkRequests(path: RequestPath): Promise<Response> {
  const session = document.cookie;
  let entry = requests.get(path);
  if (!entry || entry.session !== session) {
    const promise = fetch(path, { cache: "no-store" });
    entry = { session, promise };
    requests.set(path, entry);
    const current = entry;
    const remove = () => { if (requests.get(path) === current) requests.delete(path); };
    void promise.then(remove, remove);
  }
  return entry.promise.then(response => response.clone());
}
