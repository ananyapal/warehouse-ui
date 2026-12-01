import { useCallback, useEffect, useState } from "react";
import type { FormEvent } from "react";
import { api, ApiError } from "./api";
import type {
  CurrentUser,
  Location,
  Shuttle,
  Dashboard,
  User,
} from "./types";
import "./App.css";

type Page = "warehouse" | "dashboard" | "users";
type Dialog = "details" | "load" | "unload" | null;

const STORAGE_KEY = "warehouse_token";

function errorMessage(error: unknown): string {
  return error instanceof Error
    ? error.message
    : "Something went wrong. Please try again.";
}

function App() {
  const [token, setToken] = useState(
    () => sessionStorage.getItem(STORAGE_KEY) || ""
  );

  const [user, setUser] = useState<CurrentUser | null>(null);
  const [initializing, setInitializing] = useState(Boolean(token));

  const [page, setPage] = useState<Page>("warehouse");
  const [locations, setLocations] = useState<Location[]>([]);
  const [shuttle, setShuttle] = useState<Shuttle | null>(null);

  const [dashboard, setDashboard] = useState<Dashboard | null>(null);
  const [users, setUsers] = useState<User[]>([]);

  const [selectedCode, setSelectedCode] = useState("");
  const [dialog, setDialog] = useState<Dialog>(null);

  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [refreshError, setRefreshError] = useState("");
  const [busy, setBusy] = useState(false);
  const [lastUpdated, setLastUpdated] = useState("");

  const canManageStock =
    user?.role === "admin" || user?.role === "technician";

  const canViewDashboard =
    user?.role === "admin" || user?.role === "auditor";

  const isAdmin = user?.role === "admin";

  const selectedLocation = locations.find(
    (location) => location.code === selectedCode
  );

  const occupiedCount = locations.filter(
    (location) => location.pallet !== null
  ).length;

  const capacity = locations.filter(
    (location) => !location.is_transfer_point
  ).length;

  const freeCount = capacity - occupiedCount;

  // Clear local authentication when a token becomes invalid.
  const clearSession = useCallback(() => {
    sessionStorage.removeItem(STORAGE_KEY);
    setToken("");
    setUser(null);
    setPage("warehouse");
    setDialog(null);
    setLocations([]);
    setShuttle(null);
    setDashboard(null);
    setUsers([]);
    setNotice("");
    setRefreshError("");
    setLastUpdated("");
  }, []);

  const handleError = useCallback(
    (error: unknown) => {
      if (error instanceof ApiError && error.status === 401) {
        clearSession();
        setError("Your session has ended. Please sign in again.");
      } else {
        setError(errorMessage(error));
      }
    },
    [clearSession]
  );

  // Validate stored tokens on login and browser refresh.
  useEffect(() => {
    if (!token) return;

    let active = true;

    api.me(token)
      .then((currentUser) => {
        if (active) setUser(currentUser);
      })
      .catch((error) => {
        if (!active) return;

        if (error instanceof ApiError && error.status === 401) {
          clearSession();
          setError("Your session has ended. Please sign in again.");
        } else {
          clearSession();
          setError(errorMessage(error));
        }
      })
      .finally(() => {
        if (active) setInitializing(false);
      });

    return () => {
      active = false;
    };
  }, [token, clearSession]);

  // Retrieve the latest warehouse state.
  const refreshWarehouse = useCallback(async () => {
    const [locationData, shuttleData] = await Promise.all([
      api.getLocations(token),
      api.getShuttle(token),
    ]);

    setLocations(locationData);
    setShuttle(shuttleData);
    setLastUpdated(new Date().toLocaleTimeString());
    setRefreshError("");
  }, [token]);

  // Poll every three seconds to reflect changes from other sessions.
  useEffect(() => {
    if (!user || !token) return;

    let active = true;
    let inProgress = false;

    async function poll() {
      if (!active || inProgress) return;

      inProgress = true;

      try {
        const [locationData, shuttleData] = await Promise.all([
          api.getLocations(token),
          api.getShuttle(token),
        ]);

        if (!active) return;

        setLocations(locationData);
        setShuttle(shuttleData);
        setLastUpdated(new Date().toLocaleTimeString());
        setRefreshError("");

        if (page === "dashboard" && canViewDashboard) {
          const data = await api.getDashboard(token);

          if (active) setDashboard(data);
        }
      } catch (error) {
        if (!active) return;

        if (error instanceof ApiError && error.status === 401) {
          handleError(error);
        } else {
          setRefreshError(errorMessage(error));
        }
      } finally {
        inProgress = false;
      }
    }

    void poll();

    const interval = window.setInterval(poll, 3000);

    return () => {
      active = false;
      window.clearInterval(interval);
    };
  }, [user, token, page, canViewDashboard, handleError]);

  // Retrieve user accounts when the admin opens the users page.
  useEffect(() => {
    if (page !== "users" || !isAdmin || !token) return;

    let active = true;

    api.getUsers(token)
      .then((data) => {
        if (active) setUsers(data);
      })
      .catch((error) => {
        if (active) handleError(error);
      });

    return () => {
      active = false;
    };
  }, [page, isAdmin, token, handleError]);

  async function login(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const form = new FormData(event.currentTarget);

    setBusy(true);
    setError("");

    try {
      const result = await api.login(
        String(form.get("username")),
        String(form.get("password"))
      );

      sessionStorage.setItem(STORAGE_KEY, result.token);

      setInitializing(true);
      setToken(result.token);
    } catch (error) {
      setError(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  async function logout() {
    setBusy(true);

    try {
      await api.logout(token);
      clearSession();
      setError("");
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        clearSession();
        setError("");
      } else {
        handleError(error);
      }
    } finally {
      setBusy(false);
    }
  }

  function navigate(nextPage: Page) {
    setPage(nextPage);
    setError("");
    setNotice("");
    setDialog(null);
  }

  function selectLocation(location: Location) {
    setSelectedCode(location.code);
    setError("");
    setNotice("");

    if (location.pallet || location.is_transfer_point) {
      setDialog("details");
    } else if (canManageStock) {
      setDialog("load");
    } else {
      setDialog("details");
    }
  }

  async function loadPallet(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const form = new FormData(event.currentTarget);

    setBusy(true);
    setError("");

    try {
      await api.loadPallet(token, {
        pallet_number: String(form.get("pallet_number")),
        barcode: String(form.get("barcode")),
        product_name: String(form.get("product_name")),
        quantity: Number(form.get("quantity")),
        destination: String(form.get("destination")),
      });

      setDialog(null);
      setNotice("Pallet loaded successfully.");

      await refreshWarehouse();
    } catch (error) {
      handleError(error);
    } finally {
      setBusy(false);
    }
  }

  async function unloadPallet() {
    setBusy(true);
    setError("");

    try {
      await api.unloadPallet(token, selectedCode);

      setDialog(null);
      setNotice(
        `Pallet unloaded from ${selectedCode} through A1.`
      );

      await refreshWarehouse();
    } catch (error) {
      handleError(error);
    } finally {
      setBusy(false);
    }
  }

  async function createUser(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const formElement = event.currentTarget;
    const form = new FormData(formElement);

    setBusy(true);
    setError("");
    setNotice("");

    try {
      await api.createUser(token, {
        username: String(form.get("username")),
        password: String(form.get("password")),
        role: form.get("role") as "auditor" | "technician",
      });

      setUsers(await api.getUsers(token));
      formElement.reset();

      setNotice("User created successfully.");
    } catch (error) {
      handleError(error);
    } finally {
      setBusy(false);
    }
  }

  async function changeRole(
    account: User,
    role: "auditor" | "technician"
  ) {
    setBusy(true);
    setError("");
    setNotice("");

    try {
      await api.updateUser(token, account.id, { role });

      setUsers(await api.getUsers(token));
      setNotice("User role updated.");
    } catch (error) {
      handleError(error);
    } finally {
      setBusy(false);
    }
  }

  async function toggleAccess(account: User) {
    setBusy(true);
    setError("");
    setNotice("");

    try {
      await api.updateUser(token, account.id, {
        is_active: !account.is_active,
      });

      setUsers(await api.getUsers(token));

      setNotice(
        account.is_active
          ? "User access removed."
          : "User access restored."
      );
    } catch (error) {
      handleError(error);
    } finally {
      setBusy(false);
    }
  }

  async function resetPassword(
    event: FormEvent<HTMLFormElement>,
    account: User
  ) {
    event.preventDefault();

    const formElement = event.currentTarget;
    const form = new FormData(formElement);

    setBusy(true);
    setError("");
    setNotice("");

    try {
      await api.resetPassword(
        token,
        account.id,
        String(form.get("password"))
      );

      formElement.reset();
      setNotice(`Password reset for ${account.username}.`);
    } catch (error) {
      handleError(error);
    } finally {
      setBusy(false);
    }
  }

  if (initializing) {
    return <div className="center-screen">Loading session...</div>;
  }

  // Login screen.
  if (!user) {
    return (
      <main className="login-screen">
        <section className="login-card">
          <div className="brand-mark">W</div>

          <h1>Warehouse Manager</h1>
          <p className="muted">
            Sign in to access the warehouse.
          </p>

          {error && (
            <div className="alert error" role="alert">
              {error}
            </div>
          )}

          <form onSubmit={login}>
            <label>
              Username
              <input
                name="username"
                autoComplete="username"
                required
              />
            </label>

            <label>
              Password
              <input
                name="password"
                type="password"
                autoComplete="current-password"
                required
              />
            </label>

            <button
              className="primary full-width"
              disabled={busy}
            >
              {busy ? "Signing in..." : "Sign in"}
            </button>
          </form>
        </section>
      </main>
    );
  }

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand">
          <div className="brand-mark">W</div>
          <div>
            <strong>Warehouse Manager</strong>
            <span>Inventory operations</span>
          </div>
        </div>

        <div className="account">
          <div>
            <strong>{user.username}</strong>
            <span className="role-badge">{user.role}</span>
          </div>

          <button
            className="secondary"
            onClick={logout}
            disabled={busy}
          >
            Sign out
          </button>
        </div>
      </header>

      <nav className="navigation" aria-label="Main navigation">
        <button
          className={page === "warehouse" ? "active" : ""}
          onClick={() => navigate("warehouse")}
        >
          Warehouse
        </button>

        {canViewDashboard && (
          <button
            className={page === "dashboard" ? "active" : ""}
            onClick={() => navigate("dashboard")}
          >
            Dashboard
          </button>
        )}

        {isAdmin && (
          <button
            className={page === "users" ? "active" : ""}
            onClick={() => navigate("users")}
          >
            User management
          </button>
        )}
      </nav>

      <main className="main-content">
        {error && !dialog && (
          <div className="alert error" role="alert">
            {error}
            <button onClick={() => setError("")}>Dismiss</button>
          </div>
        )}

        {notice && (
          <div className="alert success" role="status">
            {notice}
            <button onClick={() => setNotice("")}>Dismiss</button>
          </div>
        )}

        {refreshError && (
          <div className="alert error" role="alert">
            Unable to refresh warehouse: {refreshError}
          </div>
        )}

        {page === "warehouse" && (
          <>
            <div className="page-heading">
              <div>
                <h1>Warehouse overview</h1>
                <p className="muted">
                  Monitor storage locations and pallet inventory.
                </p>
              </div>

              {canManageStock && (
                <button
                  className="primary"
                  disabled={busy || freeCount === 0}
                  onClick={() => {
                    setSelectedCode("");
                    setError("");
                    setDialog("load");
                  }}
                >
                  + Load pallet
                </button>
              )}
            </div>

            <section className="stats-grid">
              <div className="stat-card">
                <span>Storage capacity</span>
                <strong>{capacity}</strong>
                <small>Storage locations</small>
              </div>

              <div className="stat-card">
                <span>Occupied</span>
                <strong className="red-text">{occupiedCount}</strong>
                <small>Pallets in storage</small>
              </div>

              <div className="stat-card">
                <span>Available</span>
                <strong className="green-text">{freeCount}</strong>
                <small>Free storage locations</small>
              </div>
            </section>

            <div className="warehouse-layout">
              <section className="panel">
                <div className="panel-heading">
                  <h2>Storage map</h2>
                  <small className="muted">
                    Updated: {lastUpdated || "Loading..."}
                  </small>
                </div>

                <div className="legend">
                  <span><i className="dot free-dot" /> Free</span>
                  <span><i className="dot occupied-dot" /> Occupied</span>
                  <span><i className="dot transfer-dot" /> Transfer point</span>
                </div>

                {locations.length === 0 ? (
                  <p>Loading warehouse locations...</p>
                ) : (
                  <div className="warehouse-grid">
                    <div />
                    {["A", "B", "C", "D", "E"].map((column) => (
                      <div className="axis-label" key={column}>
                        {column}
                      </div>
                    ))}

                    {[1, 2, 3, 4, 5].map((row) => (
                      <div className="warehouse-row" key={row}>
                        <div className="axis-label">{row}</div>

                        {["A", "B", "C", "D", "E"].map((column) => {
                          const code = `${column}${row}`;

                          const location = locations.find(
                            (item) => item.code === code
                          );

                          if (!location) return <div key={code} />;

                          const state = location.is_transfer_point
                            ? "transfer"
                            : location.pallet
                              ? "occupied"
                              : "free";

                          return (
                            <button
                              key={code}
                              className={`location ${state}`}
                              aria-label={`${code} ${state}`}
                              onClick={() => selectLocation(location)}
                            >
                              <strong>{code}</strong>
                              <span>
                                {state === "transfer"
                                  ? "Transfer"
                                  : state === "occupied"
                                    ? "Occupied"
                                    : "Free"}
                              </span>
                              <small>
                                {location.pallet?.pallet_number ||
                                  (state === "transfer" ? "↔" : "—")}
                              </small>
                            </button>
                          );
                        })}
                      </div>
                    ))}
                  </div>
                )}

                <p className="map-note">
                  A1 is the transfer point and cannot store pallets.
                  Select a location to view details.
                </p>
              </section>

              <aside className="panel shuttle-panel">
                <h2>Shuttle status</h2>

                {shuttle ? (
                  <>
                    <div className="shuttle-icon">▣</div>

                    <h3>{shuttle.identifier}</h3>

                    <span className="status-badge">
                      {shuttle.status}
                    </span>

                    <div className="battery-label">
                      <span>Battery level</span>
                      <strong>{shuttle.battery_percentage}%</strong>
                    </div>

                    <progress
                      aria-label="Shuttle battery"
                      value={shuttle.battery_percentage}
                      max={100}
                    />

                    <p className="muted">
                      Stored shuttle status. Physical movement is
                      not simulated.
                    </p>
                  </>
                ) : (
                  <p>Loading shuttle...</p>
                )}
              </aside>
            </div>
          </>
        )}

        {page === "dashboard" && canViewDashboard && (
          <>
            <h1>Occupancy dashboard</h1>
            <p className="muted">
              Current inventory and historical storage utilization.
            </p>

            {dashboard ? (
              <>
                <section className="stats-grid">
                  <div className="stat-card">
                    <span>Total capacity</span>
                    <strong>{dashboard.capacity}</strong>
                  </div>

                  <div className="stat-card">
                    <span>Occupied</span>
                    <strong>{dashboard.occupied_count}</strong>
                  </div>

                  <div className="stat-card">
                    <span>Available</span>
                    <strong>{dashboard.free_count}</strong>
                  </div>
                </section>

                <section className="panel">
                  <h2>Storage occupancy — last 7 days</h2>

                  <div className="legend">
                    <span><i className="dot occupied-dot" /> Occupied</span>
                    <span><i className="dot free-dot" /> Free</span>
                  </div>

                  <div className="history-chart">
                    {dashboard.history.map((record) => (
                      <div className="chart-column" key={record.date}>
                        <span className="chart-value">
                          {record.occupied_count ?? "N/A"}
                        </span>

                        <div className="chart-track">
                          {record.occupied_count !== null &&
                            dashboard.capacity > 0 && (
                              <>
                                <div
                                  className="chart-free"
                                  style={{
                                    height: `${
                                      ((record.free_count ?? 0) /
                                        dashboard.capacity) * 100
                                    }%`,
                                  }}
                                />
                                <div
                                  className="chart-occupied"
                                  style={{
                                    height: `${
                                      (record.occupied_count /
                                        dashboard.capacity) * 100
                                    }%`,
                                  }}
                                />
                              </>
                            )}
                        </div>

                        <small>{record.date.slice(5)}</small>
                      </div>
                    ))}
                  </div>

                  <div className="table-wrapper">
                    <table>
                      <thead>
                        <tr>
                          <th>Date</th>
                          <th>Occupied</th>
                          <th>Free</th>
                        </tr>
                      </thead>

                      <tbody>
                        {dashboard.history.map((record) => (
                          <tr key={record.date}>
                            <td>{record.date}</td>
                            <td>{record.occupied_count ?? "N/A"}</td>
                            <td>{record.free_count ?? "N/A"}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </section>

                <section className="panel">
                  <h2>Current pallet inventory</h2>

                  <p>
                    Total product units:{" "}
                    <strong>
                      {locations.reduce(
                        (total, location) =>
                          total + (location.pallet?.quantity ?? 0),
                        0
                      )}
                    </strong>
                  </p>

                  <div className="table-wrapper">
                    <table>
                      <thead>
                        <tr>
                          <th>Location</th>
                          <th>Pallet</th>
                          <th>Product</th>
                          <th>Quantity</th>
                        </tr>
                      </thead>

                      <tbody>
                        {locations
                          .filter((location) => location.pallet)
                          .map((location) => (
                            <tr key={location.id}>
                              <td>{location.code}</td>
                              <td>{location.pallet?.pallet_number}</td>
                              <td>{location.pallet?.product_name}</td>
                              <td>{location.pallet?.quantity}</td>
                            </tr>
                          ))}
                      </tbody>
                    </table>
                  </div>
                </section>
              </>
            ) : (
              <p>Loading dashboard...</p>
            )}
          </>
        )}

        {page === "users" && isAdmin && (
          <>
            <h1>User management</h1>
            <p className="muted">
              Create accounts and manage warehouse access.
            </p>

            <section className="panel">
              <h2>Create user</h2>

              <form className="create-user-form" onSubmit={createUser}>
                <label>
                  Username
                  <input name="username" maxLength={150} required />
                </label>

                <label>
                  Password
                  <input
                    name="password"
                    type="password"
                    minLength={12}
                    maxLength={128}
                    autoComplete="new-password"
                    required
                  />
                </label>

                <label>
                  Role
                  <select name="role">
                    <option value="auditor">Auditor</option>
                    <option value="technician">Technician</option>
                  </select>
                </label>

                <button className="primary" disabled={busy}>
                  Create user
                </button>
              </form>
            </section>

            <section className="panel">
              <h2>Existing accounts</h2>

              <div className="table-wrapper">
                <table>
                  <thead>
                    <tr>
                      <th>Username</th>
                      <th>Role</th>
                      <th>Status</th>
                      <th>Reset password</th>
                      <th>Access</th>
                    </tr>
                  </thead>

                  <tbody>
                    {users.map((account) => (
                      <tr key={account.id}>
                        <td>{account.username}</td>

                        <td>
                          {account.role === "admin" ? (
                            "Admin"
                          ) : (
                            <select
                              aria-label={`Role for ${account.username}`}
                              value={account.role}
                              disabled={busy}
                              onChange={(event) =>
                                void changeRole(
                                  account,
                                  event.target.value as
                                    | "auditor"
                                    | "technician"
                                )
                              }
                            >
                              <option value="auditor">Auditor</option>
                              <option value="technician">Technician</option>
                            </select>
                          )}
                        </td>

                        <td>
                          {account.is_active ? "Active" : "Inactive"}
                        </td>

                        <td>
                          {account.role !== "admin" && (
                            <form
                              className="inline-form"
                              onSubmit={(event) =>
                                resetPassword(event, account)
                              }
                            >
                              <input
                                name="password"
                                type="password"
                                aria-label={`New password for ${account.username}`}
                                placeholder="New password"
                                minLength={12}
                                maxLength={128}
                                autoComplete="new-password"
                                required
                              />

                              <button
                                className="secondary"
                                disabled={busy}
                              >
                                Reset
                              </button>
                            </form>
                          )}
                        </td>

                        <td>
                          {account.role !== "admin" ? (
                            <button
                              className={
                                account.is_active ? "danger" : "secondary"
                              }
                              disabled={busy}
                              onClick={() => void toggleAccess(account)}
                            >
                              {account.is_active
                                ? "Deactivate"
                                : "Reactivate"}
                            </button>
                          ) : (
                            "Protected"
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          </>
        )}
      </main>

      {dialog && (
        <div className="modal-overlay">
          <section
            className="modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="dialog-title"
          >
            <div className="panel-heading">
              <h2 id="dialog-title">
                {dialog === "load"
                  ? "Load pallet"
                  : dialog === "unload"
                    ? "Confirm unload"
                    : `Location ${selectedCode}`}
              </h2>

              <button
                className="close-button"
                aria-label="Close dialog"
                disabled={busy}
                onClick={() => {
                  setDialog(null);
                  setError("");
                }}
              >
                ×
              </button>
            </div>

            {error && (
              <div className="alert error" role="alert">
                {error}
              </div>
            )}

            {dialog === "details" && selectedLocation && (
              <>
                {selectedLocation.is_transfer_point ? (
                  <p>
                    A1 is the transfer point used for loading and
                    unloading pallets. Permanent storage is not allowed.
                  </p>
                ) : selectedLocation.pallet ? (
                  <>
                    <dl className="details-list">
                      <dt>Status</dt>
                      <dd>Occupied</dd>

                      <dt>Pallet number</dt>
                      <dd>{selectedLocation.pallet.pallet_number}</dd>

                      <dt>Barcode</dt>
                      <dd>{selectedLocation.pallet.barcode}</dd>

                      <dt>Product</dt>
                      <dd>{selectedLocation.pallet.product_name}</dd>

                      <dt>Quantity</dt>
                      <dd>{selectedLocation.pallet.quantity}</dd>

                      <dt>Loaded at</dt>
                      <dd>
                        {new Date(
                          selectedLocation.pallet.loaded_at
                        ).toLocaleString()}
                      </dd>
                    </dl>

                    {canManageStock && (
                      <button
                        className="danger full-width"
                        onClick={() => setDialog("unload")}
                      >
                        Unload pallet
                      </button>
                    )}
                  </>
                ) : (
                  <p>This storage location is free.</p>
                )}
              </>
            )}

            {dialog === "load" && canManageStock && (
              <form onSubmit={loadPallet}>
                <label>
                  Pallet number
                  <input
                    name="pallet_number"
                    maxLength={50}
                    required
                  />
                </label>

                <label>
                  Barcode
                  <input name="barcode" maxLength={100} required />
                </label>

                <label>
                  Product name
                  <input
                    name="product_name"
                    maxLength={200}
                    required
                  />
                </label>

                <label>
                  Quantity
                  <input
                    name="quantity"
                    type="number"
                    min={1}
                    step={1}
                    required
                  />
                </label>

                <label>
                  Destination
                  <select
                    name="destination"
                    defaultValue={selectedCode}
                    required
                  >
                    <option value="">Select storage location</option>

                    {locations
                      .filter(
                        (location) =>
                          !location.is_transfer_point &&
                          !location.pallet
                      )
                      .map((location) => (
                        <option key={location.id} value={location.code}>
                          {location.code}
                        </option>
                      ))}
                  </select>
                </label>

                <button className="primary full-width" disabled={busy}>
                  {busy ? "Loading..." : "Confirm load"}
                </button>
              </form>
            )}

            {dialog === "unload" && canManageStock && (
              <>
                <p>
                  Unload the pallet from <strong>{selectedCode}</strong>{" "}
                  through transfer point A1?
                </p>

                <p className="muted">
                  The pallet will leave warehouse inventory immediately.
                </p>

                <div className="modal-actions">
                  <button
                    className="secondary"
                    disabled={busy}
                    onClick={() => setDialog("details")}
                  >
                    Cancel
                  </button>

                  <button
                    className="danger"
                    disabled={busy || !selectedLocation?.pallet}
                    onClick={unloadPallet}
                  >
                    {busy ? "Unloading..." : "Confirm unload"}
                  </button>
                </div>
              </>
            )}
          </section>
        </div>
      )}
    </div>
  );
}

export default App;