
/* =====================================================
   CAREERFLOW 3.0
   Authenticated Job Tracker + Resume Analyzer
===================================================== */

"use strict";

const API_URL = "http://127.0.0.1:8000";
const TOKEN_KEY = "careerFlowAccessToken";
const PROFILE_KEY = "careerFlowProfile";

let applications = [];
let currentUser = null;
let profilePreferences = {
    role: "Job Seeker",
    workspace: "CareerFlow Job Tracker"
};

let resumeHistoryLoaded = false;
let isLoadingResumeHistory = false;

const pageInfo = {
    dashboard: {
        title: "Dashboard",
        subtitle: "Track your career progress."
    },
    applications: {
        title: "Applications",
        subtitle: "Manage and monitor your job applications."
    },
    interviews: {
        title: "Interviews",
        subtitle: "Prepare for your upcoming opportunities."
    },
    resume: {
        title: "Resume Analyzer",
        subtitle: "Compare your resume with job requirements."
    },
    settings: {
        title: "Settings",
        subtitle: "Manage your CareerFlow workspace."
    }
};

const $ = id => document.getElementById(id);
const getToken = () => localStorage.getItem(TOKEN_KEY);

/* =====================================================
   PROFILE PREFERENCES
===================================================== */

function readPreferences() {
    try {
        const saved = JSON.parse(
            localStorage.getItem(PROFILE_KEY) || "{}"
        );

        profilePreferences = {
            role: typeof saved.role === "string"
                ? saved.role
                : "Job Seeker",

            workspace: typeof saved.workspace === "string"
                ? saved.workspace
                : "CareerFlow Job Tracker"
        };
    } catch {
        localStorage.removeItem(PROFILE_KEY);
    }
}

/* =====================================================
   AUTHENTICATION UI
===================================================== */

function showAuth(mode = "login") {
    $("appShell").hidden = true;
    $("authScreen").hidden = false;

    $("loginPanel").hidden = mode !== "login";
    $("registerPanel").hidden = mode !== "register";

    $("loginMessage").textContent = "";
    $("registerMessage").textContent = "";
}

function showApplication() {
    $("authScreen").hidden = true;
    $("appShell").hidden = false;
}

function setFormBusy(form, busy, busyText) {
    const button = form.querySelector('button[type="submit"]');

    if (!button) return;

    if (busy) {
        button.dataset.originalText = button.textContent;
        button.disabled = true;
        button.textContent = busyText;
    } else {
        button.disabled = false;
        button.textContent =
            button.dataset.originalText || "Submit";
    }
}

/* =====================================================
   API REQUEST HANDLER
===================================================== */

async function apiRequest(endpoint, options = {}) {
    const headers = { ...(options.headers || {}) };

    // FormData must not receive a manually assigned
    // Content-Type header. The browser creates its boundary.
    const isFormData = options.body instanceof FormData;

    if (
        options.body &&
        !isFormData &&
        !headers["Content-Type"]
    ) {
        headers["Content-Type"] = "application/json";
    }

    const token = getToken();

    if (
        token &&
        endpoint !== "/auth/login" &&
        endpoint !== "/auth/register"
    ) {
        headers.Authorization = `Bearer ${token}`;
    }

    let response;

    try {
        response = await fetch(`${API_URL}${endpoint}`, {
            ...options,
            headers
        });
    } catch (error) {
        console.error("Network error:", error);

        throw new Error(
            "Cannot connect to CareerFlow backend. " +
            "Check that FastAPI is running at http://127.0.0.1:8000."
        );
    }

    const data = await response.json().catch(() => ({}));

    if (
        response.status === 401 &&
        !endpoint.startsWith("/auth/")
    ) {
        handleSessionExpired();

        throw new Error(
            "Your session has expired. Please sign in again."
        );
    }

    if (!response.ok) {
        let detail =
            data.detail ||
            data.message ||
            `Request failed (${response.status})`;

        if (Array.isArray(detail)) {
            detail = detail
                .map(item => item.msg || "Invalid input")
                .join(", ");
        }

        throw new Error(String(detail));
    }

    return data;
}

/* =====================================================
   SESSION MANAGEMENT
===================================================== */

function handleSessionExpired() {
    localStorage.removeItem(TOKEN_KEY);

    currentUser = null;
    applications = [];
    resumeHistoryLoaded = false;

    showAuth("login");

    $("loginMessage").textContent =
        "Your session expired. Please sign in again.";
}

async function login(email, password) {
    const data = await apiRequest("/auth/login", {
        method: "POST",
        body: JSON.stringify({ email, password })
    });

    if (!data.access_token) {
        throw new Error(
            "The server did not return an access token."
        );
    }

    localStorage.setItem(TOKEN_KEY, data.access_token);

    await loadCurrentUser();
    await enterWorkspace();
}

async function register(name, email, password) {
    await apiRequest("/auth/register", {
        method: "POST",
        body: JSON.stringify({
            name,
            email,
            password
        })
    });

    await login(email, password);
}

async function loadCurrentUser() {
    const data = await apiRequest("/auth/me");

    currentUser = data.user || data;

    if (!currentUser || !currentUser.email) {
        throw new Error(
            "Could not read your account profile from the server."
        );
    }
}

async function enterWorkspace() {
    readPreferences();
    renderProfile();

    showApplication();
    showPage("dashboard");

    await loadApplications();
}

function logout(message = "") {
    localStorage.removeItem(TOKEN_KEY);

    currentUser = null;
    applications = [];
    resumeHistoryLoaded = false;

    $("applicationForm").reset();
    $("resumeForm").reset();

    closeModal();
    showAuth("login");

    if (message) {
        $("loginMessage").textContent = message;
    }
}

/* =====================================================
   AUTHENTICATION EVENTS
===================================================== */

$("showRegisterBtn").addEventListener("click", () => {
    showAuth("register");
});

$("showLoginBtn").addEventListener("click", () => {
    showAuth("login");
});

$("loginForm").addEventListener("submit", async event => {
    event.preventDefault();

    const form = event.currentTarget;
    const message = $("loginMessage");

    message.textContent = "";

    setFormBusy(form, true, "Signing in...");

    try {
        await login(
            $("loginEmail").value.trim(),
            $("loginPassword").value
        );
    } catch (error) {
        localStorage.removeItem(TOKEN_KEY);
        message.textContent = error.message;
    } finally {
        setFormBusy(form, false);
    }
});

$("registerForm").addEventListener("submit", async event => {
    event.preventDefault();

    const form = event.currentTarget;
    const message = $("registerMessage");

    message.textContent = "";

    const name = $("registerName").value.trim();
    const email = $("registerEmail").value.trim();
    const password = $("registerPassword").value;
    const confirmation = $("confirmPassword").value;

    if (password.length < 8) {
        message.textContent =
            "Password must contain at least 8 characters.";
        return;
    }

    if (password !== confirmation) {
        message.textContent = "Passwords do not match.";
        return;
    }

    setFormBusy(form, true, "Creating account...");

    try {
        await register(name, email, password);
    } catch (error) {
        localStorage.removeItem(TOKEN_KEY);
        message.textContent = error.message;
    } finally {
        setFormBusy(form, false);
    }
});

$("logoutBtn").addEventListener("click", () => logout());

$("settingsLogoutBtn").addEventListener("click", () => logout());

/* =====================================================
   NAVIGATION
===================================================== */

function showPage(pageName) {
    if (!pageInfo[pageName]) return;

    document.querySelectorAll(".page").forEach(page => {
        page.classList.remove("active");
    });

    $(`page-${pageName}`).classList.add("active");

    document.querySelectorAll(".nav-item").forEach(button => {
        button.classList.toggle(
            "active",
            button.dataset.page === pageName
        );
    });

    $("pageTitle").textContent = pageInfo[pageName].title;
    $("pageSubtitle").textContent = pageInfo[pageName].subtitle;

    $("addApplicationBtn").style.display =
        ["dashboard", "applications"].includes(pageName)
            ? "block"
            : "none";

    renderApplications();

    if (pageName === "resume") {
        loadResumeHistory();
    }
}

document.querySelectorAll(".nav-item").forEach(button => {
    button.addEventListener("click", () => {
        showPage(button.dataset.page);
    });
});

document.querySelectorAll("[data-goto]").forEach(button => {
    button.addEventListener("click", () => {
        showPage(button.dataset.goto);
    });
});

/* =====================================================
   USER PROFILE
===================================================== */

function renderProfile() {
    if (!currentUser) return;

    const name =
        currentUser.name ||
        currentUser.email ||
        "CareerFlow User";

    $("profileName").value = name;
    $("accountEmail").value = currentUser.email || "";

    $("profileRole").value = profilePreferences.role;
    $("workspaceName").value = profilePreferences.workspace;

    $("sidebarName").textContent = name;
    $("sidebarRole").textContent =
        currentUser.email || "CareerFlow Member";

    $("profileAvatar").textContent =
        name.charAt(0).toUpperCase();
}

$("saveProfileBtn").addEventListener("click", () => {
    const role = $("profileRole").value.trim();
    const workspace = $("workspaceName").value.trim();

    if (!role || !workspace) {
        alert(
            "Please fill in your job title and workspace name."
        );
        return;
    }

    profilePreferences = { role, workspace };

    localStorage.setItem(
        PROFILE_KEY,
        JSON.stringify(profilePreferences)
    );

    renderProfile();

    $("profileMessage").textContent =
        "Preferences saved in this browser.";
});

$("userProfile").addEventListener("click", () => {
    showPage("settings");
    $("profileRole").focus();
});

/* =====================================================
   APPLICATION MODAL
===================================================== */

const modal = $("modalOverlay");
const applicationForm = $("applicationForm");

function openModal() {
    applicationForm.reset();

    const now = new Date();

    $("applicationDate").value = new Date(
        now.getTime() - now.getTimezoneOffset() * 60000
    ).toISOString().slice(0, 10);

    modal.classList.add("open");
    $("company").focus();
}

function closeModal() {
    modal.classList.remove("open");
}

$("addApplicationBtn").addEventListener("click", openModal);
$("closeModalBtn").addEventListener("click", closeModal);
$("cancelBtn").addEventListener("click", closeModal);

modal.addEventListener("click", event => {
    if (event.target === modal) {
        closeModal();
    }
});

document.addEventListener("keydown", event => {
    if (event.key === "Escape") {
        closeModal();
    }
});

/* =====================================================
   LOAD APPLICATIONS
===================================================== */

async function loadApplications() {
    $("dashboardApplications").innerHTML = emptyState(
        "Loading applications...",
        "Retrieving your applications from MongoDB."
    );

    try {
        const result = await apiRequest("/applications");

        applications = Array.isArray(result) ? result : [];

        renderApplications();
    } catch (error) {
        $("dashboardApplications").innerHTML = emptyState(
            "Unable to load applications",
            error.message
        );

        $("applicationsList").innerHTML = emptyState(
            "Unable to load applications",
            error.message
        );

        if (getToken()) {
            console.error("Application loading failed:", error);
        }
    }
}

/* =====================================================
   CREATE APPLICATION
===================================================== */

applicationForm.addEventListener("submit", async event => {
    event.preventDefault();

    const newApplication = {
        company: $("company").value.trim(),
        role: $("role").value.trim(),
        location: $("location").value.trim(),
        jobLink: $("jobLink").value.trim(),
        applicationDate: $("applicationDate").value,
        status: $("applicationStatus").value,
        notes: $("notes").value.trim()
    };

    const submitButton =
        applicationForm.querySelector('button[type="submit"]');

    submitButton.disabled = true;
    submitButton.textContent = "Saving...";

    try {
        const created = await apiRequest("/applications", {
            method: "POST",
            body: JSON.stringify(newApplication)
        });

        applications.unshift(created.application);

        renderApplications();
        closeModal();
        showPage("dashboard");

        alert(
            "Application saved successfully to your account!"
        );
    } catch (error) {
        alert(
            "Could not save application: " + error.message
        );
    } finally {
        submitButton.disabled = false;
        submitButton.textContent = "Save Application";
    }
});

/* =====================================================
   UPDATE APPLICATION STATUS
===================================================== */

async function updateStatus(id, newStatus) {
    const application = applications.find(
        item => String(item.id) === String(id)
    );

    if (!application) return;

    const updatedApplication = {
        ...application,
        status: newStatus
    };

    try {
        const result = await apiRequest(
            `/applications/${encodeURIComponent(id)}`,
            {
                method: "PUT",
                body: JSON.stringify(updatedApplication)
            }
        );
        await loadApplications();

        renderApplications();
    } catch (error) {
        alert(
            "Could not update application: " + error.message
        );

        renderApplications();
    }
}

/* =====================================================
   DELETE APPLICATION
===================================================== */

async function deleteApplication(id) {
    if (
        !confirm(
            "Are you sure you want to delete this application?"
        )
    ) {
        return;
    }

    try {
        await apiRequest(
            `/applications/${encodeURIComponent(id)}`,
            { method: "DELETE" }
        );

        applications = applications.filter(
            item => String(item.id) !== String(id)
        );

        renderApplications();
    } catch (error) {
        alert(
            "Could not delete application: " + error.message
        );
    }
}

/* =====================================================
   SAFE HTML HELPERS
===================================================== */

function escapeHTML(value) {
    return String(value ?? "").replace(/[&<>"']/g, character => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;"
    })[character]);
}

function safeJobLink(value) {
    try {
        const url = new URL(value);

        return ["https:", "http:"].includes(url.protocol)
            ? url.href
            : "";
    } catch {
        return "";
    }
}

/* =====================================================
   APPLICATION CARD
===================================================== */

function createApplicationCard(application) {
    const company = escapeHTML(application.company);
    const role = escapeHTML(application.role);
    const location = escapeHTML(
        application.location || "Location not specified"
    );
    const date = escapeHTML(
        application.applicationDate || "Date not specified"
    );
    const status = escapeHTML(application.status);
    const notes = escapeHTML(application.notes);
    const safeLink = safeJobLink(application.jobLink);
    const initial = escapeHTML(
        (application.company || "?").charAt(0).toUpperCase()
    );
    const id = escapeHTML(application.id);

    return `
        <div class="application-card">
            <div class="company-info">
                <div class="company-icon">${initial}</div>
                <div>
                    <h3>${company}</h3>
                    <p>${role}</p>
                    <div class="application-meta">
                        ${location} · ${date}
                    </div>
                    ${notes
                        ? `<div class="application-meta">Notes: ${notes}</div>`
                        : ""}
                    ${safeLink
                        ? `<div class="application-meta">
                            <a href="${escapeHTML(safeLink)}"
                               target="_blank"
                               rel="noopener noreferrer"
                               class="job-link">View Job →</a>
                           </div>`
                        : ""}
                </div>
            </div>

            <div class="card-actions">
                <select class="status-select"
                        data-action="status"
                        data-id="${id}"
                        aria-label="Application status">
                    ${["Applied", "Interview", "Selected", "Rejected"].map(value => `
                        <option value="${value}"
                            ${status === value ? "selected" : ""}>
                            ${value}
                        </option>
                    `).join("")}
                </select>

                <button class="delete-button"
                        data-action="delete"
                        data-id="${id}"
                        title="Delete application"
                        aria-label="Delete application">✕</button>
            </div>
        </div>
    `;
}

document.addEventListener("change", event => {
    if (event.target.matches('[data-action="status"]')) {
        updateStatus(
            event.target.dataset.id,
            event.target.value
        );
    }
});

document.addEventListener("click", event => {
    const button = event.target.closest('[data-action="delete"]');

    if (button) {
        deleteApplication(button.dataset.id);
    }
});

/* =====================================================
   EMPTY STATE
===================================================== */

function emptyState(title, message) {
    return `
        <div class="empty-state">
            <h3>${escapeHTML(title)}</h3>
            <p>${escapeHTML(message)}</p>
        </div>
    `;
}

/* =====================================================
   RENDER APPLICATIONS AND DASHBOARD
===================================================== */

function renderApplications() {
    const total = applications.length;

    const interviews = applications.filter(
        item => item.status === "Interview"
    ).length;

    const offers = applications.filter(
        item => item.status === "Selected"
    ).length;

    const responses = applications.filter(
        item => item.status !== "Applied"
    ).length;

    $("totalApplications").textContent = total;
    $("totalInterviews").textContent = interviews;
    $("totalOffers").textContent = offers;

    $("responseRate").textContent =
        (total ? Math.round(responses / total * 100) : 0) + "%";

    const recent = applications.slice(0, 4);

    $("dashboardApplications").innerHTML = recent.length
        ? recent.map(createApplicationCard).join("")
        : emptyState(
            "No applications yet",
            "Click Add Application to start tracking your job search."
        );

    const search = $("searchInput").value.toLowerCase().trim();
    const statusFilter = $("statusFilter").value;

    const filtered = applications.filter(item => {
        const matchesSearch =
            (item.company || "").toLowerCase().includes(search) ||
            (item.role || "").toLowerCase().includes(search);

        return matchesSearch &&
            (statusFilter === "all" || item.status === statusFilter);
    });

    $("applicationsList").innerHTML = filtered.length
        ? filtered.map(createApplicationCard).join("")
        : emptyState(
            "No applications found",
            "Try changing your search or filter."
        );

    const interviewItems = applications.filter(
        item => item.status === "Interview"
    );

    $("interviewsList").innerHTML = interviewItems.length
        ? interviewItems.map(createApplicationCard).join("")
        : emptyState(
            "No interviews yet",
            "Applications marked as Interview will appear here."
        );
}

$("searchInput").addEventListener("input", renderApplications);
$("statusFilter").addEventListener("change", renderApplications);

/* =====================================================
   CLEAR APPLICATIONS
===================================================== */

$("clearDataBtn").addEventListener("click", async event => {
    if (!applications.length) {
        alert("There are no applications to delete.");
        return;
    }

    if (
        !confirm(
            "This will permanently delete all applications belonging to your account. Continue?"
        )
    ) {
        return;
    }

    const button = event.currentTarget;

    button.disabled = true;
    button.textContent = "Deleting...";

    try {
        for (const application of [...applications]) {
            await apiRequest(
                `/applications/${encodeURIComponent(application.id)}`,
                { method: "DELETE" }
            );
        }

        applications = [];
        renderApplications();

        alert("All your applications have been deleted.");
    } catch (error) {
        alert(
            "Some applications may remain. Refreshing your data: " +
            error.message
        );

        await loadApplications();
    } finally {
        button.disabled = false;
        button.textContent = "Clear All My Applications";
    }
});

/* =====================================================
   RESUME ANALYZER - INPUT
===================================================== */

const resumeForm = $("resumeForm");

$("jobDescription").addEventListener("input", () => {
    const length = $("jobDescription").value.length;

    $("jobDescriptionCount").textContent =
        `${length} / 20000 characters`;
});

/* =====================================================
   RESUME ANALYZER - SKILL TAGS
===================================================== */

function renderSkillTags(skills, emptyMessage) {
    if (!Array.isArray(skills) || skills.length === 0) {
        return `
            <p class="resume-empty-text">
                ${escapeHTML(emptyMessage)}
            </p>
        `;
    }

    return `
        <div class="skill-tags">
            ${skills.map(skill => `
                <span class="skill-tag">
                    ${escapeHTML(skill)}
                </span>
            `).join("")}
        </div>
    `;
}

/* =====================================================
   RESUME ANALYZER - RESULTS
===================================================== */

function renderResumeAnalysis(analysis) {
    const percentage = Math.max(
        0,
        Math.min(100, Number(analysis.match_percentage) || 0)
    );

    const matchedSkills = Array.isArray(analysis.matched_skills)
        ? analysis.matched_skills
        : [];

    const missingSkills = Array.isArray(analysis.missing_skills)
        ? analysis.missing_skills
        : [];

    const suggestions = Array.isArray(analysis.suggestions)
        ? analysis.suggestions
        : [];

    $("resumeResults").innerHTML = `
        <div class="settings-card resume-result-card">
            <div class="result-heading">
                <div>
                    <span class="welcome-tag">ANALYSIS COMPLETE</span>
                    <h2>Resume Analysis Results</h2>
                    <p>${escapeHTML(analysis.filename || "Uploaded resume")}</p>
                </div>

                <div class="match-score">
                    <strong>${percentage}%</strong>
                    <span>Skill Match</span>
                </div>
            </div>

            <div class="score-track">
                <div class="score-fill"
                     style="width: ${percentage}%"></div>
            </div>

            <p class="score-explanation">
                This percentage represents the overlap between detected
                resume skills and job description skills.
            </p>

            <div class="skill-result-grid">
                <div class="skill-result-box">
                    <h3>✓ Matched Skills (${matchedSkills.length})</h3>
                    ${renderSkillTags(
                        matchedSkills,
                        "No matching skills detected."
                    )}
                </div>

                <div class="skill-result-box missing-skills-box">
                    <h3>＋ Skills to Develop (${missingSkills.length})</h3>
                    ${renderSkillTags(
                        missingSkills,
                        "No missing skills detected."
                    )}
                </div>
            </div>

            <div class="skill-detail-grid">
                <div>
                    <h3>Skills found in your resume</h3>
                    ${renderSkillTags(
                        analysis.resume_skills,
                        "No skills detected."
                    )}
                </div>

                <div>
                    <h3>Skills detected in job description</h3>
                    ${renderSkillTags(
                        analysis.job_skills,
                        "No skills detected."
                    )}
                </div>
            </div>

            <div class="suggestions-box">
                <h3>Improvement Suggestions</h3>
                ${
                    suggestions.length
                    ? `<ul>
                        ${suggestions.map(suggestion => `
                            <li>${escapeHTML(suggestion)}</li>
                        `).join("")}
                       </ul>`
                    : `<p class="resume-empty-text">
                        No suggestions were returned.
                       </p>`
                }
            </div>
        </div>
    `;

    $("resumeResults").scrollIntoView({
        behavior: "smooth",
        block: "start"
    });
}

/* =====================================================
   RESUME ANALYZER - PDF UPLOAD
===================================================== */

async function analyzeResume(event) {
    event.preventDefault();

    const file = $("resumeFile").files[0];
    const jobDescription = $("jobDescription").value.trim();

    const message = $("resumeMessage");
    const results = $("resumeResults");
    const button = $("analyzeResumeBtn");

    message.textContent = "";

    if (!file) {
        message.textContent = "Please upload a PDF resume.";
        return;
    }

    if (!jobDescription) {
        message.textContent = "Please enter a job description.";
        return;
    }

    const formData = new FormData();
    formData.append("file", file);
    formData.append("job_description", jobDescription);

    button.disabled = true;
    button.textContent = "Analyzing...";

    try {
        const response = await apiRequest("/resume/analyze", {
            method: "POST",
            body: formData
        });

        console.log("Resume Response:", response);

        const analysis = response.analysis || response;

        renderResumeAnalysis(analysis);

        message.textContent =
            response.message || "Analysis completed successfully.";

    } catch (error) {
        console.error(error);
        message.textContent =
            error.message || "Resume analysis failed.";
    } finally {
        button.disabled = false;
        button.textContent = "✧ Analyze Resume";
    }
}


if (resumeForm) {
    resumeForm.addEventListener("submit", analyzeResume);
}

/* =====================================================
   RESUME ANALYZER - HISTORY
===================================================== */

async function loadResumeHistory() {
    if (isLoadingResumeHistory) return;

    isLoadingResumeHistory = true;

    const historyContainer = $("resumeHistory");

    historyContainer.innerHTML = emptyState(
        "Loading analysis history...",
        "Retrieving your saved analyses."
    );

    try {
        const history = await apiRequest("/resume/history");

        if (!Array.isArray(history) || history.length === 0) {
            historyContainer.innerHTML = emptyState(
                "No analysis history yet",
                "Your completed resume analyses will appear here."
            );

            resumeHistoryLoaded = true;
            return;
        }

        historyContainer.innerHTML = history.map(item => {
            const percentage = Math.max(
                0,
                Math.min(
                    100,
                    Number(item.match_percentage) || 0
                )
            );

            const date = item.created_at
                ? new Date(item.created_at).toLocaleString()
                : "Date unavailable";

            const matchedCount =
                Array.isArray(item.matched_skills)
                    ? item.matched_skills.length
                    : 0;

            const missingCount =
                Array.isArray(item.missing_skills)
                    ? item.missing_skills.length
                    : 0;

            return `
                <div class="resume-history-card">
                    <div class="history-file-icon">PDF</div>

                    <div class="history-file-info">
                        <h3>
                            ${escapeHTML(
                                item.filename || "Resume analysis"
                            )}
                        </h3>

                        <p>${escapeHTML(date)}</p>

                        <small>
                            ${matchedCount} matched skills ·
                            ${missingCount} missing skills
                        </small>
                    </div>

                    <div class="history-score">
                        ${percentage}%
                    </div>

                    <button
                        type="button"
                        class="secondary-button history-view-button"
                        data-resume-history-id="${escapeHTML(item.id)}">
                        View
                    </button>
                </div>
            `;
        }).join("");

        resumeHistoryLoaded = true;

    } catch (error) {
        historyContainer.innerHTML = emptyState(
            "Unable to load history",
            error.message
        );

        console.error("Resume history failed:", error);

    } finally {
        isLoadingResumeHistory = false;
    }
}

/* =====================================================
   VIEW SAVED RESUME ANALYSIS
===================================================== */

async function viewResumeHistory(analysisId) {
    try {
        const analysis = await apiRequest(
            `/resume/history/${encodeURIComponent(analysisId)}`
        );

        const result = analysis.analysis || analysis;

        if (
            typeof result !== "object" ||
            !("match_percentage" in result)
        ) {
            throw new Error(
                "The saved analysis response has an unexpected format."
            );
        }

        renderResumeAnalysis(result);

        $("resumeMessage").textContent =
            "Showing a previously saved analysis.";

    } catch (error) {
        alert(
            "Could not open this analysis: " + error.message
        );
    }
}

$("resumeHistory").addEventListener("click", event => {
    const button = event.target.closest(
        "[data-resume-history-id]"
    );

    if (!button) return;

    viewResumeHistory(button.dataset.resumeHistoryId);
});

$("refreshResumeHistoryBtn").addEventListener("click", () => {
    loadResumeHistory();
});

/* =====================================================
   INITIALIZE APPLICATION
===================================================== */

async function initializeCareerFlow() {
    if (!getToken()) {
        showAuth("login");
        return;
    }

    try {
        await loadCurrentUser();
        await enterWorkspace();

    } catch (error) {
        console.error(
            "Session restoration failed:",
            error
        );

        localStorage.removeItem(TOKEN_KEY);
        currentUser = null;

        showAuth("login");

        $("loginMessage").textContent =
            "Please sign in to continue. " + error.message;
    }
}

readPreferences();
initializeCareerFlow();
