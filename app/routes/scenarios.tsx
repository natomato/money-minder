// The layout that wraps every Scenario page.
import { Form, Link, Outlet } from "react-router";

import { useOptionalUser } from "~/utils";

export default function ScenariosLayout() {
  const user = useOptionalUser();
  return (
    <div className="flex h-full flex-col">
      <header className="flex items-center justify-between bg-slate-800 p-4 text-white">
        <h1 className="text-3xl font-bold">
          <Link to=".">Financial Planner</Link>
        </h1>
        {user ? (
          <>
            <p>{user.email}</p>
            <Form action="/logout" method="post">
              <button
                type="submit"
                className="rounded bg-slate-600 px-4 py-2 text-blue-100 hover:bg-blue-500 active:bg-blue-600"
              >
                Logout
              </button>
            </Form>
          </>
        ) : (
          <Link
            to="/login"
            className="rounded bg-slate-600 px-4 py-2 text-blue-100 hover:bg-blue-500 active:bg-blue-600"
          >
            Log in
          </Link>
        )}
      </header>
      <Outlet />
    </div>
  );
}
