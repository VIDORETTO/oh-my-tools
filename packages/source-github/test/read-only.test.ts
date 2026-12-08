import { describe, expect, it } from "vitest";
import { OmtError } from "@oh-my-tools/core";
import { createGitHubClient } from "@oh-my-tools/source-github/client";
import { graphqlOperationTypes } from "@oh-my-tools/source-github/read-only";

function spyFetch() {
  const calls: { url: string; method: string }[] = [];
  const fetch = async (input: string | URL | Request, init?: RequestInit): Promise<Response> => {
    calls.push({ url: String(input), method: init?.method ?? "GET" });
    const body = String(input).endsWith("/graphql") ? { data: { viewer: { login: "octo" } } } : { login: "octo" };
    return new Response(JSON.stringify(body), { status: 200, headers: { "content-type": "application/json" } });
  };
  return { calls, fetch };
}

async function expectWriteBlocked(promise: Promise<unknown>): Promise<void> {
  const error = await promise.then(
    () => undefined,
    (caught: unknown) => caught,
  );
  expect(error).toBeInstanceOf(OmtError);
  expect((error as OmtError).code).toBe("write_blocked");
}

describe("AC-046: the client refuses writes before they leave the machine", () => {
  it("blocks REST methods other than GET/HEAD with zero fetch calls", async () => {
    const spy = spyFetch();
    const client = createGitHubClient({ token: "gho_TESTE", fetch: spy.fetch });

    await expectWriteBlocked(client.request("POST /user/repos", { name: "x" }));
    await expectWriteBlocked(client.request("PUT /user/starred/{owner}/{repo}", { owner: "o", repo: "r" }));
    await expectWriteBlocked(client.request("PATCH /user", { name: "x" }));
    await expectWriteBlocked(client.request("DELETE /repos/{owner}/{repo}", { owner: "o", repo: "r" }));

    expect(spy.calls).toEqual([]);
  });

  it("blocks GraphQL mutations and subscriptions with zero fetch calls", async () => {
    const spy = spyFetch();
    const client = createGitHubClient({ token: "gho_TESTE", fetch: spy.fetch });

    await expectWriteBlocked(client.graphql('mutation { addStar(input: { starrableId: "x" }) { clientMutationId } }'));
    await expectWriteBlocked(client.graphql("query A { viewer { login } }\nmutation B { removeStar(input: {starrableId: \"x\"}) { clientMutationId } }"));
    await expectWriteBlocked(client.graphql("subscription { x }"));
    await expectWriteBlocked(client.request("POST /graphql", { query: "mutation { deleteRepository { id } }" }));
    await expectWriteBlocked(client.request("POST /graphql", { query: "fragment F on User { login }" }));
    await expectWriteBlocked(client.request("POST /graphql", { query: "query { x" }));

    expect(spy.calls).toEqual([]);
  });

  it("lets GET, HEAD and GraphQL queries through", async () => {
    const spy = spyFetch();
    const client = createGitHubClient({ token: "gho_TESTE", fetch: spy.fetch });

    await client.request("GET /user");
    await client.request("HEAD /user");
    const data = await client.graphql<{ viewer: { login: string } }>("query { viewer { login } }");

    expect(data.viewer.login).toBe("octo");
    expect(spy.calls.map((call) => call.method)).toEqual(["GET", "HEAD", "POST"]);
    expect(spy.calls[2]?.url).toBe("https://api.github.com/graphql");
  });
});

describe("graphqlOperationTypes reads operation types, not loose text", () => {
  it.each([
    ["{ viewer { login } }", ["query"]],
    ["query Q($n: Int = 1) { viewer { login } }", ["query"]],
    ["# mutation { x }\nquery { viewer { login } }", ["query"]],
    ['query { search(query: "mutation { x }", type: REPOSITORY, first: 1) { repositoryCount } }', ["query"]],
    ['query { a(b: """ mutation """) { c } }', ["query"]],
    ["query Q($i: In = {a: {b: 1}}) { x } fragment F on User { login }", ["query"]],
    ["query A { x } mutation B { y }", ["query", "mutation"]],
    ["subscription { x }", ["subscription"]],
  ])("%s", (document, expected) => {
    expect(graphqlOperationTypes(document)).toEqual(expected);
  });

  it.each(["", "   ", "query { x", "type Query { x: Int }", 'query { a(b: "unterminated) }'])(
    "returns null for an invalid document: %j",
    (document) => {
      expect(graphqlOperationTypes(document)).toBeNull();
    },
  );
});
