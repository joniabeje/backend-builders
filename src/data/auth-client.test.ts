// Lab 9: tests for the browser sign-in helpers (#61, #90). fetch is stubbed, so these
// run without a server.
import { afterEach, describe, it, vi } from "vitest";
import assert from "node:assert/strict";
import { AuthClientError, signIn, signOut } from "./auth-client";

const STUDENT = {
  id: "student",
  email: "student@cea.howard.edu",
  name: "Demo Student",
  role: "student",
};

function jsonResponse(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("signIn against the API", () => {
  it("posts the credentials with the session cookie and returns the user", async () => {
    vi.stubEnv("VITE_USE_MOCKS", "false");
    const fetchMock = vi.fn(async () => jsonResponse({ user: STUDENT }));
    vi.stubGlobal("fetch", fetchMock);

    const user = await signIn("student@cea.howard.edu", "student-demo");

    assert.deepEqual(user, STUDENT);
    assert.equal(fetchMock.mock.calls.length, 1);
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    assert.equal(url, "/api/auth/sign-in");
    assert.equal(init.method, "POST");
    assert.equal(init.credentials, "include");
    assert.deepEqual(JSON.parse(String(init.body)), {
      email: "student@cea.howard.edu",
      password: "student-demo",
    });
  });

  it("throws AuthClientError with the server's message and status on 401", async () => {
    vi.stubEnv("VITE_USE_MOCKS", "false");
    vi.stubGlobal("fetch", async () => jsonResponse({ error: "Invalid email or password." }, 401));

    await assert.rejects(
      () => signIn("student@cea.howard.edu", "wrong"),
      (error: unknown) => {
        assert.ok(error instanceof AuthClientError);
        assert.equal(error.status, 401);
        assert.equal(error.message, "Invalid email or password.");
        return true;
      },
    );
  });

  it("passes the 429 rate-limit message through", async () => {
    vi.stubEnv("VITE_USE_MOCKS", "false");
    vi.stubGlobal("fetch", async () =>
      jsonResponse({ error: "Too many failed sign-in attempts. Try again later." }, 429),
    );

    await assert.rejects(
      () => signIn("student@cea.howard.edu", "wrong"),
      (error: unknown) => {
        assert.ok(error instanceof AuthClientError);
        assert.equal(error.status, 429);
        assert.match(error.message, /Too many failed sign-in attempts/);
        return true;
      },
    );
  });

  it("falls back to a generic message when the error body is not JSON", async () => {
    vi.stubEnv("VITE_USE_MOCKS", "false");
    vi.stubGlobal("fetch", async () => new Response("<html>502</html>", { status: 502 }));

    await assert.rejects(
      () => signIn("student@cea.howard.edu", "student-demo"),
      (error: unknown) => {
        assert.ok(error instanceof AuthClientError);
        assert.equal(error.status, 502);
        assert.equal(error.message, "Sign in failed.");
        return true;
      },
    );
  });

  it("treats a 200 without a user as a failed sign-in", async () => {
    vi.stubEnv("VITE_USE_MOCKS", "false");
    vi.stubGlobal("fetch", async () => jsonResponse({}));

    await assert.rejects(() => signIn("a@b.edu", "x"), AuthClientError);
  });
});

describe("signIn under VITE_USE_MOCKS", () => {
  it("signs in a seeded demo account without calling fetch", async () => {
    vi.stubEnv("VITE_USE_MOCKS", "true");
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    const user = await signIn("Student@CEA.howard.edu", "student-demo");

    assert.equal(user.role, "student");
    assert.equal(fetchMock.mock.calls.length, 0);
  });

  it("rejects a wrong password with a 401 AuthClientError", async () => {
    vi.stubEnv("VITE_USE_MOCKS", "true");

    await assert.rejects(
      () => signIn("student@cea.howard.edu", "nope"),
      (error: unknown) => {
        assert.ok(error instanceof AuthClientError);
        assert.equal(error.status, 401);
        return true;
      },
    );
  });
});

describe("signOut", () => {
  it("posts to /api/auth/sign-out with credentials", async () => {
    vi.stubEnv("VITE_USE_MOCKS", "false");
    const fetchMock = vi.fn(async () => jsonResponse({ ok: true }));
    vi.stubGlobal("fetch", fetchMock);

    await signOut();

    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    assert.equal(url, "/api/auth/sign-out");
    assert.equal(init.method, "POST");
    assert.equal(init.credentials, "include");
  });

  it("does nothing under VITE_USE_MOCKS", async () => {
    vi.stubEnv("VITE_USE_MOCKS", "true");
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    await signOut();

    assert.equal(fetchMock.mock.calls.length, 0);
  });
});
