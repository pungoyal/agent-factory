// Minimal GitHub REST client. The token passed in decides what the caller can do.
export interface Issue {
  number: number;
  title: string;
  body: string | null;
  labels: { name: string }[];
  html_url: string;
  created_at: string;
  closed_at: string | null;
  pull_request?: unknown;
}

export function gh(token: string) {
  const call = async <T>(method: string, path: string, body?: unknown): Promise<T> => {
    const res = await fetch(`https://api.github.com${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: "application/vnd.github+json",
        "X-GitHub-Api-Version": "2022-11-28",
        ...(body ? { "Content-Type": "application/json" } : {}),
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    if (!res.ok) throw new Error(`GitHub ${method} ${path}: ${res.status} ${await res.text()}`);
    return (res.status === 204 ? undefined : await res.json()) as T;
  };

  return {
    issues: (repo: string, labels: string, state = "open", since?: string) =>
      call<Issue[]>("GET", `/repos/${repo}/issues?labels=${encodeURIComponent(labels)}&state=${state}&per_page=100${since ? `&since=${since}` : ""}`),
    createIssue: (repo: string, title: string, body: string, labels: string[]) =>
      call<Issue>("POST", `/repos/${repo}/issues`, { title, body, labels }),
    comment: (repo: string, n: number, body: string) => call("POST", `/repos/${repo}/issues/${n}/comments`, { body }),
    addLabels: (repo: string, n: number, labels: string[]) => call("POST", `/repos/${repo}/issues/${n}/labels`, { labels }),
    removeLabel: (repo: string, n: number, label: string) =>
      call("DELETE", `/repos/${repo}/issues/${n}/labels/${encodeURIComponent(label)}`).catch(() => undefined),
    pulls: (repo: string, state = "closed") =>
      call<{ number: number; merged_at: string | null; title: string; head: { ref: string }; labels: { name: string }[] }[]>(
        "GET",
        `/repos/${repo}/pulls?state=${state}&per_page=100&sort=updated&direction=desc`,
      ),
  };
}
