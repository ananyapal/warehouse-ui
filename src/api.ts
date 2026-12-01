import type {
  LoginResponse,
  CurrentUser,
  Location,
  Shuttle,
  Dashboard,
  LoadPalletInput,
  Pallet,
  User,
  CreateUserInput,
  UpdateUserInput,
} from "./types";

// Support both local development and deployed API URLs.
const baseUrl = (
  import.meta.env.VITE_API_BASE_URL ||
  "http://127.0.0.1:8000"
).replace(/\/+$/, "");

const API_BASE_URL = baseUrl.endsWith("/api")
  ? baseUrl
  : `${baseUrl}/api`;

export class ApiError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

// Shared HTTP request handler for all backend endpoints.
async function request<T>(
  path: string,
  options: RequestInit = {},
  token?: string
): Promise<T> {
  const headers = new Headers(options.headers);

  headers.set("Accept", "application/json");

  if (options.body) {
    headers.set("Content-Type", "application/json");
  }

  if (token) {
    headers.set("Authorization", `Token ${token}`);
  }

  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    headers,
  });

  const data = await response.json().catch(() => null);

  if (!response.ok) {
    // Handle both DRF validation errors and custom API errors.
    const message =
      data?.error ||
      data?.detail ||
      (data && typeof data === "object"
        ? Object.entries(data)
            .map(([field, errors]) => {
              const detail = Array.isArray(errors)
                ? errors.join(", ")
                : String(errors);

              return `${field}: ${detail}`;
            })
            .join("\n")
        : `Request failed (${response.status})`);

    throw new ApiError(message, response.status);
  }

  return data as T;
}

export const api = {
  // Authentication.
  login: (username: string, password: string) =>
    request<LoginResponse>("/login/", {
      method: "POST",
      body: JSON.stringify({ username, password }),
    }),

  logout: (token: string) =>
    request<{ message: string }>(
      "/logout/",
      { method: "POST" },
      token
    ),

  me: (token: string) =>
    request<CurrentUser>("/me/", {}, token),

  // Warehouse information.
  getLocations: (token: string) =>
    request<Location[]>("/locations/", {}, token),

  getShuttle: (token: string) =>
    request<Shuttle>("/shuttle/", {}, token),

  getDashboard: (token: string) =>
    request<Dashboard>("/dashboard/", {}, token),

  // Stock operations.
  loadPallet: (token: string, data: LoadPalletInput) =>
    request<Pallet>(
      "/load/",
      {
        method: "POST",
        body: JSON.stringify(data),
      },
      token
    ),

  unloadPallet: (token: string, location: string) =>
    request<{ message: string }>(
      "/unload/",
      {
        method: "POST",
        body: JSON.stringify({ location }),
      },
      token
    ),

  // Admin user management.
  getUsers: (token: string) =>
    request<User[]>("/users/", {}, token),

  createUser: (token: string, data: CreateUserInput) =>
    request<User>(
      "/users/",
      {
        method: "POST",
        body: JSON.stringify(data),
      },
      token
    ),

  updateUser: (
    token: string,
    userId: number,
    data: UpdateUserInput
  ) =>
    request<User>(
      `/users/${userId}/`,
      {
        method: "PATCH",
        body: JSON.stringify(data),
      },
      token
    ),

  resetPassword: (
    token: string,
    userId: number,
    password: string
  ) =>
    request<{ message: string }>(
      `/users/${userId}/reset-password/`,
      {
        method: "POST",
        body: JSON.stringify({ password }),
      },
      token
    ),
};