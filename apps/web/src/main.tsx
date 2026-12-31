import ReactDOM from "react-dom/client";
import { BrowserRouter, Route, Routes } from "react-router-dom";

import { AuthProvider } from "./contexts/AuthContext";
import AboutPage from "./pages/about/page";
import AdminPage from "./pages/admin/page";
import AuthCallbackPage from "./pages/auth/callback";
import LoginPage from "./pages/auth/login";
import RegisterPage from "./pages/auth/register";
import ChatPage from "./pages/chat/page";
import ContactPage from "./pages/contact/page";
import HomePage from "./pages/page";
import ProjectDetailPage from "./pages/projects/detail";
import ProjectsPage from "./pages/projects/page";
import ProjectPreviewPage from "./pages/projects/preview";
import ProjectSettingsPage from "./pages/projects/settings";
import ProjectWorkspacePage from "./pages/projects/workspace";
import SettingsPage from "./pages/settings/page";
import SharedProjectPage from "./pages/share/page";
import TicketDetailPage from "./pages/tickets/detail";
import TicketsPage from "./pages/tickets/page";
import ProjectWizardPage from "./pages/wizard/page";
import "@cloudflare/kumo/styles";
import Layout from "./Layout";
import "./pages/globals.css";
import React from "react";

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
          <Route path="/auth/callback" element={<AuthCallbackPage />} />
          <Route path="/share/:token" element={<SharedProjectPage />} />
          <Route element={<Layout />}>
            <Route path="/" element={<HomePage />} />
            <Route path="/about" element={<AboutPage />} />
            <Route path="/contact" element={<ContactPage />} />
            <Route path="/chat" element={<ChatPage />} />
            <Route path="/wizard" element={<ProjectWizardPage />} />
            <Route path="/projects" element={<ProjectsPage />} />
            <Route path="/projects/:id" element={<ProjectDetailPage />} />
            <Route
              path="/projects/:id/settings"
              element={<ProjectSettingsPage />}
            />
            <Route
              path="/projects/:id/workspace"
              element={<ProjectWorkspacePage />}
            />
            <Route
              path="/projects/:id/preview"
              element={<ProjectPreviewPage />}
            />
            <Route path="/tickets" element={<TicketsPage />} />
            <Route path="/tickets/:id" element={<TicketDetailPage />} />
            <Route path="/admin" element={<AdminPage />} />
            <Route path="/settings" element={<SettingsPage />} />
          </Route>
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  </React.StrictMode>,
);
