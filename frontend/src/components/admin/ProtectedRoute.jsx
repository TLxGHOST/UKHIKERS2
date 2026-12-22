import { useEffect, useState } from "react";
import { Link, Navigate } from "react-router-dom";
import api from "../../api/axios";

export default function ProtectedRoute({ children }) {
  const [state, setState] = useState("loading");
  const token = localStorage.getItem("adminToken");
  useEffect(() => {
    if (!token) return;
    const controller = new AbortController();
    api.get("/admin/me", { signal: controller.signal })
      .then(() => setState("allowed"))
      .catch(error => {
        if (controller.signal.aborted) return;
        setState([401, 403].includes(error.response?.status) ? "denied" : "error");
      });
    return () => controller.abort();
  }, [token]);
  if (!token || state === "denied") return <Navigate to="/admin/login" replace />;
  if (state === "error") return <p>Unable to verify staff access. <Link to="/admin/login">Return to sign in</Link></p>;
  return state === "allowed" ? children : <p role="status">Verifying staff access…</p>;
}
