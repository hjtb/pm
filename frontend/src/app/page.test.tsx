import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import Home from "@/app/page";
import { initialData } from "@/lib/kanban";

const mockFetch = (signedIn: boolean) => {
  let session = signedIn;
  const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
    if (url === "/api/me") {
      return session
        ? Response.json({ username: "user" })
        : new Response(null, { status: 401 });
    }
    if (url === "/api/login") {
      const { password } = JSON.parse(init?.body as string);
      session = password === "password";
      return session
        ? Response.json({ username: "user" })
        : new Response(null, { status: 401 });
    }
    if (url === "/api/signup") {
      const { username } = JSON.parse(init?.body as string);
      if (username === "user") {
        return new Response(null, { status: 409 });
      }
      session = true;
      return Response.json({ username });
    }
    if (url === "/api/board") {
      return Response.json(initialData);
    }
    if (url === "/api/logout") {
      session = false;
      return Response.json({ ok: true });
    }
    throw new Error(`Unexpected fetch ${url}`);
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
};

const signIn = async (password: string) => {
  await userEvent.type(await screen.findByLabelText("Username"), "user");
  await userEvent.type(screen.getByLabelText("Password"), password);
  await userEvent.click(screen.getByRole("button", { name: /sign in/i }));
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("Home", () => {
  it("shows the login form when signed out", async () => {
    mockFetch(false);
    render(<Home />);
    expect(await screen.findByRole("button", { name: /sign in/i })).toBeInTheDocument();
    expect(screen.queryByText("Kanban Studio", { selector: "h1" })).toBeInTheDocument();
    expect(screen.queryAllByTestId(/column-/)).toHaveLength(0);
  });

  it("shows the board when already signed in", async () => {
    mockFetch(true);
    render(<Home />);
    expect(await screen.findAllByTestId(/column-/)).toHaveLength(5);
  });

  it("signs in with valid credentials", async () => {
    const fetchMock = mockFetch(false);
    render(<Home />);
    await signIn("password");
    expect(await screen.findAllByTestId(/column-/)).toHaveLength(5);
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/login",
      expect.objectContaining({
        body: JSON.stringify({ username: "user", password: "password" }),
      })
    );
  });

  it("shows an error for invalid credentials", async () => {
    mockFetch(false);
    render(<Home />);
    await signIn("wrong");
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Invalid username or password"
    );
    expect(screen.queryAllByTestId(/column-/)).toHaveLength(0);
  });

  it("signs up a new user", async () => {
    const fetchMock = mockFetch(false);
    render(<Home />);
    await userEvent.click(await screen.findByRole("button", { name: /create an account/i }));
    await userEvent.type(screen.getByLabelText("Username"), "alice");
    await userEvent.type(screen.getByLabelText("Password"), "secret-pass");
    await userEvent.click(screen.getByRole("button", { name: "Sign up" }));
    expect(await screen.findAllByTestId(/column-/)).toHaveLength(5);
    expect(fetchMock).toHaveBeenCalledWith("/api/signup", expect.anything());
  });

  it("shows an error when the username is taken", async () => {
    mockFetch(false);
    render(<Home />);
    await userEvent.click(await screen.findByRole("button", { name: /create an account/i }));
    await userEvent.type(screen.getByLabelText("Username"), "user");
    await userEvent.type(screen.getByLabelText("Password"), "secret-pass");
    await userEvent.click(screen.getByRole("button", { name: "Sign up" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("That username is taken");
  });

  it("logs out back to the login form", async () => {
    mockFetch(true);
    render(<Home />);
    await userEvent.click(await screen.findByRole("button", { name: /log out/i }));
    expect(await screen.findByRole("button", { name: /sign in/i })).toBeInTheDocument();
  });

  it("shows an error when the server cannot be reached", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => {
      throw new TypeError("Failed to fetch");
    }));
    render(<Home />);
    expect(
      await screen.findByText(/could not reach the server/i, { selector: "[role=alert]" })
    ).toBeInTheDocument();
  });
});
