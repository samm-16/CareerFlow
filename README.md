# CareerFlow — Job Application Tracker

CareerFlow is a full-stack web application designed to help job seekers organize job applications, monitor interview progress, and analyze how well their resumes match job descriptions.

## Features

- **Dashboard:** View application statistics, interviews, offers, and response rate.
- **Application Management:** Add, view, update, search, and delete job applications.
- **Resume Analyzer:** Upload a PDF resume and compare its skills against a job description.
- **Analysis History:** View previously saved resume analyses.
- **Authentication:** Register, sign in, and securely access user-specific data.
- **Settings:** Manage profile information.

## Technology Stack

| Layer | Technologies |
|---|---|
| Frontend | HTML, CSS, JavaScript |
| Backend | Python, FastAPI |
| Database | MongoDB Atlas |
| Authentication | JWT, Argon2 |
| PDF Processing | PyMuPDF |

## Resume Matching

CareerFlow extracts skills from the uploaded PDF resume and the supplied job description. It calculates a skill-overlap match percentage and identifies matched skills, missing skills, and improvement suggestions.

**Note:** The match percentage is a basic skill-overlap indicator, not a complete ATS score or a prediction of hiring outcomes.

## Project Structure

```text
CareerFlow/
│
├── backend/
│   ├── main.py
│   └── .env
│
├── index.html
├── style.css
├── script.js
└── README.md
```

## Running the Project Locally

### 1. Clone the repository

```bash
git clone YOUR_GITHUB_REPOSITORY_URL
cd CareerFlow
```

### 2. Set up the Python environment

```bash
python -m venv venv
```

Activate it on Windows:

```powershell
venv\Scripts\Activate.ps1
```

Install the backend dependencies:

```bash
pip install fastapi uvicorn pymongo python-dotenv "pwdlib[argon2]" PyJWT python-multipart email-validator pymupdf
```

### 3. Configure environment variables

Create a `.env` file inside the `backend` directory and configure the MongoDB connection and authentication secrets required by the backend.

Never commit `.env` or expose database credentials and secret keys.

### 4. Start the backend

```bash
cd backend
python -m uvicorn main:app --reload
```

Backend: `http://127.0.0.1:8000`

API documentation: `http://127.0.0.1:8000/docs`

### 5. Start the frontend

Open another terminal:

```bash
cd CareerFlow
python -m http.server 5500
```

Frontend: `http://127.0.0.1:5500`

## Project Goals

CareerFlow was developed as a practical full-stack project to explore frontend development, REST API integration, database operations, authentication, and basic resume skill analysis.

## Future Improvements

- Advanced NLP-based resume analysis
- More detailed application analytics
- Interview reminders and calendar integration
- Resume improvement recommendations
- Deployment with a production-ready configuration

---

**CareerFlow — Organize your applications. Track your progress. Build your career.**