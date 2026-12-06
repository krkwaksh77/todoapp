type Handler = (req: Request, ctx: { params: Promise<{ id: string }> }) => Promise<Response>;

/** Invokes a Route Handler directly, the way Next.js would. */
export async function call(
  handler: Handler | ((req: Request) => Promise<Response>),
  opts: { method?: string; url?: string; body?: unknown; id?: string } = {},
) {
  const { method = "GET", url = "http://test/api", body, id = "" } = opts;
  const req = new Request(url, {
    method,
    headers: body === undefined ? undefined : { "content-type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const res = await (handler as Handler)(req, { params: Promise.resolve({ id }) });
  const text = await res.text();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const json: any = text ? JSON.parse(text) : null;
  return { status: res.status, json };
}
