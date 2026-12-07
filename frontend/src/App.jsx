import { Navigate, Route, Routes } from "react-router-dom";
import { useAuth } from "./lib/context";
import Layout from "./components/Layout";
import Landing from "./pages/Landing";
import { Forgot, Login, Register } from "./pages/Auth";
import Dashboard from "./pages/Dashboard";
import Planner from "./pages/Planner";
import Live from "./pages/Live";
import Scanner from "./pages/Scanner";
import MapPage from "./pages/MapPage";
import Alerts from "./pages/Alerts";
import Emergency from "./pages/Emergency";
import VoicePage from "./pages/VoicePage";
import Reports from "./pages/Reports";
import { Profile, Settings } from "./pages/Profile";
import Admin from "./pages/Admin";

function Guard({ children, admin }) {
  const { user, loading } = useAuth();
  if (loading) return <p style={{ padding: "2rem" }} role="status">Loading…</p>;
  if (!user) return <Navigate to="/login" replace />;
  if (admin && user.role !== "admin") return <Navigate to="/app" replace />;
  return children;
}

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Landing />} />
      <Route path="/login" element={<Login />} />
      <Route path="/register" element={<Register />} />
      <Route path="/forgot" element={<Forgot />} />
      <Route path="/app" element={<Guard><Layout /></Guard>}>
        <Route index element={<Dashboard />} />
        <Route path="planner" element={<Planner />} />
        <Route path="live" element={<Live />} />
        <Route path="scanner" element={<Scanner />} />
        <Route path="map" element={<MapPage />} />
        <Route path="alerts" element={<Alerts />} />
        <Route path="emergency" element={<Emergency />} />
        <Route path="voice" element={<VoicePage />} />
        <Route path="reports" element={<Reports />} />
        <Route path="profile" element={<Profile />} />
        <Route path="settings" element={<Settings />} />
        <Route path="admin" element={<Guard admin><Admin /></Guard>} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
