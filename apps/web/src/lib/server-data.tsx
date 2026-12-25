import { HydrationBoundary, QueryClient, dehydrate, type QueryKey } from "@tanstack/react-query";
import { upstreamUrl } from "@/lib/upstream";

/** Reads the API from the web server, for the first render of a page. An answer is kept five
 *  minutes. `status` is 0 when the API does not answer in time (or during the build, where there
 *  is none): the page is then served without its data and the browser asks for it. */
export async function readApi<T>(path: string): Promise<{ data: T | null; status: number }> {
  try {
    const res = await fetch(`${upstreamUrl(process.env.API_URL)}${path}`, { next: { revalidate: 300 }, signal: AbortSignal.timeout(4000) });
    return { data: res.ok ? ((await res.json()) as T) : null, status: res.status };
  } catch {
    return { data: null, status: 0 };
  }
}

/** Renders a page with the answers its `useQuery` calls will look for, so that the first HTML
 *  already holds the figures. `key` is the query key of the component, `path` its API path. */
export async function WithData({ queries, children }: { queries: { key: QueryKey; path: string }[]; children: React.ReactNode }) {
  const client = new QueryClient();
  await Promise.all(queries.map(async ({ key, path }) => {
    const { data } = await readApi(path);
    if (data !== null) client.setQueryData(key, data);
  }));
  return <HydrationBoundary state={dehydrate(client)}>{children}</HydrationBoundary>;
}
