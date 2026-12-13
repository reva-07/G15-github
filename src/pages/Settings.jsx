import { useState } from "react";
import { useAuth } from "../hooks/useAuth";
import { useTheme } from "../hooks/useTheme";
import { useToast } from "../hooks/useToast";
import { api } from "../services/api";

export default function Settings() {
  const { user } = useAuth();
  const { theme, setTheme, resolvedTheme } = useTheme();
  const { addToast } = useToast();
  const modeInfo = api.getMode();

  const [activeTab, setActiveTab] = useState("appearance"); // 'appearance' | 'profile'

  function handleSelectTheme(nextTheme, label) {
    setTheme(nextTheme);
    addToast(`${label} applied`, "info");
  }

  function handleThemeCardKeyDown(e, nextTheme, label) {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      handleSelectTheme(nextTheme, label);
    }
  }

  return (
    <>
      <div className="dash-toolbar">
        <div>
          <h1 className="dash-page-heading">Settings</h1>
          <p className="dash-page-sub">
            Manage your preferences and account details.
          </p>
        </div>
      </div>

      {/* Settings Tabs */}
      <div className="settings-tabs" role="tablist">
        <button
          className={`settings-tab-btn ${activeTab === "appearance" ? "active" : ""}`}
          onClick={() => setActiveTab("appearance")}
          role="tab"
          aria-selected={activeTab === "appearance"}
        >
          🎨 Appearance & Theme
        </button>
        <button
          className={`settings-tab-btn ${activeTab === "profile" ? "active" : ""}`}
          onClick={() => setActiveTab("profile")}
          role="tab"
          aria-selected={activeTab === "profile"}
        >
          👤 Account Profile
        </button>
      </div>

      {/* Tab Content */}
      <div className="settings-card">
        {activeTab === "appearance" && (
          <div>
            <h3 className="settings-card-title">Color Theme</h3>
            <p className="settings-card-desc">
              Choose your preferred workspace aesthetic. High-contrast typography and paper styles are maintained across both light and dark themes.
            </p>

            <div className="theme-options-grid">
              <div
                className={`theme-card ${theme === "light" ? "active" : ""}`}
                onClick={() => handleSelectTheme("light", "Light theme")}
                onKeyDown={(e) => handleThemeCardKeyDown(e, "light", "Light theme")}
                role="button"
                tabIndex={0}
              >
                <div className="theme-preview-box light-preview">
                  <div className="preview-mini-header"></div>
                  <div className="preview-mini-line"></div>
                  <div className="preview-mini-line short"></div>
                </div>
                <div className="theme-title">Light Mode</div>
                <div className="theme-subtitle">Clean emerald & warm paper</div>
              </div>

              <div
                className={`theme-card ${theme === "dark" ? "active" : ""}`}
                onClick={() => handleSelectTheme("dark", "Dark theme")}
                onKeyDown={(e) => handleThemeCardKeyDown(e, "dark", "Dark theme")}
                role="button"
                tabIndex={0}
              >
                <div className="theme-preview-box dark-preview">
                  <div className="preview-mini-header"></div>
                  <div className="preview-mini-line"></div>
                  <div className="preview-mini-line short"></div>
                </div>
                <div className="theme-title">Dark Mode</div>
                <div className="theme-subtitle">Deep charcoal & slate teal</div>
              </div>

              <div
                className={`theme-card ${theme === "system" ? "active" : ""}`}
                onClick={() => handleSelectTheme("system", "System theme")}
                onKeyDown={(e) => handleThemeCardKeyDown(e, "system", "System theme")}
                role="button"
                tabIndex={0}
              >
                <div className="theme-preview-box system-preview">
                  <div className="preview-mini-split">
                    <div className="split-left"></div>
                    <div className="split-right"></div>
                  </div>
                </div>
                <div className="theme-title">System Default</div>
                <div className="theme-subtitle">
                  Matches OS ({resolvedTheme} active)
                </div>
              </div>
            </div>
          </div>
        )}

        {activeTab === "profile" && (
          <div>
            <h3 className="settings-card-title">Account Details</h3>
            <p className="settings-card-desc">
              Information associated with your current session.
            </p>

            <div className="profile-details-grid">
              <div className="profile-field">
                <span className="profile-field-label">Display Name</span>
                <span className="profile-field-value">{user?.name || "Anonymous User"}</span>
              </div>
              <div className="profile-field">
                <span className="profile-field-label">Email Address</span>
                <span className="profile-field-value">{user?.email || "No email"}</span>
              </div>
              <div className="profile-field">
                <span className="profile-field-label">User Identifier (UID)</span>
                <code className="profile-field-code">{user?.id || "N/A"}</code>
              </div>
              <div className="profile-field">
                <span className="profile-field-label">Session Storage</span>
                <span className="profile-field-value">
                  {modeInfo.isCloud ? "Supabase Auth JWT Token" : "Local Browser Session (localStorage)"}
                </span>
              </div>
            </div>
          </div>
        )}
      </div>
    </>
  );
}
