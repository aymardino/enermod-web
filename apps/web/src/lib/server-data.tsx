import { connection } from "next/server";
import { HydrationBoundary, QueryClient, dehydrate, type QueryKey } from "@tanstack/react-query";
import { upstreamUrl } from "@/lib/upstream";

/** Reads the API from the web server, for the first render of a page. An answer is kept five
 *  minutes, unless `once` (a search typed by a visitor is not worth keeping). `status` is 0 when
 *  the API does not answer in time (or during the build, where there is none): the page is then
 *  served without its data and the browser asks for it. */
export async function readApi<T>(path: string, once = false): Promise<{ data: T | null; status: number }> {
  try {
    const res = await fetch(`${upstreamUrl(process.env.API_URL)}${path}`, { ...(once ? { cache: "no-store" } : { next: { revalidate: 300 } }), signal: AbortSignal.timeout(4000) });
    return { data: res.ok ? ((await res.json()) as T) : null, status: res.status };
  } catch {
    return { data: null, status: 0 };
  }
}

/** Renders a page with the answers its `useQuery` calls will look for, so that the first HTML
 *  already holds the figures. `key` is the query key of the component, `path` its API path.
 *
 *  Such a page is rendered on request, never during the build (the API is not reachable there);
 *  the answers themselves are kept five minutes. */
export async function WithData({ queries, children }: { queries: { key: QueryKey; path: string; once?: boolean }[]; children: React.ReactNode }) {
  await connection();
  const client = new QueryClient();
  await Promise.all(queries.map(async ({ key, path, once }) => {
    const { data } = await readApi(path, once);
    if (data !== null) client.setQueryData(key, data);
  }));
  return <HydrationBoundary state={dehydrate(client)}>{children}</HydrationBoundary>;
}
