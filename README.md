# CareerFlow — Job Application Tracker & Resume Analyzer

<p align="center">
  <strong>Your Career. Your Journey. Your Next Opportunity.</strong>
</p>

CareerFlow is a full-stack web application designed to help job seekers organize their job applications, track interview progress, and analyze their resumes against job descriptions.

It provides a centralized career workspace with secure user authentication, application management, and resume skill-match analysis.

## 🌐 Live Demo

- **Website:** https://careerflowresume.netlify.app
- **Backend API:** https://careerflow-w6p7.onrender.com
- **API Health:** https://careerflow-w6p7.onrender.com/health
- **GitHub Repository:** https://github.com/samm-16/CareerFlow

## ✨ Features

### 📊 Dashboard
- Track total job applications.
- Monitor interviews and offers.
- View application response rate.
- Access recent applications.

### 💼 Job Application Tracker
- Create, view, update, and delete job applications.
- Track company, job role, location, application date, and status.
- Search and filter applications.
- Manage application progress.

### 📄 Resume Analyzer
- Upload PDF resumes.
- Compare resume skills against a job description.
- Calculate a skill-match percentage.
- Identify matched and missing skills.
- Receive skill improvement suggestions.

### 📚 Analysis History
- Save completed resume analyses.
- View previous analysis results.
- Retrieve analysis history after signing in.

### 🔐 Authentication & Settings
- User registration and login.
- JWT-based authentication.
- Password hashing using Argon2.
- User-specific application and resume history.
- Profile and workspace preferences.
- Secure sign-out and session management.

## 🛠️ Tech Stack

| Layer | Technologies |
|---|---|
| Frontend | HTML5, CSS3, JavaScript |
| Backend | Python, FastAPI |
| Database | MongoDB Atlas |
| Authentication | JWT, Argon2 |
| PDF Processing | PyMuPDF |
| API Documentation | Swagger UI |
| Frontend Hosting | Netlify |
| Backend Hosting | Render |
| Database Hosting | MongoDB Atlas |
| Version Control | Git, GitHub |

## 🏗️ System Architecture

```text
                 User / Browser
                       |
                       v
             Netlify Frontend
          HTML + CSS + JavaScript
                       |
                REST API Requests
                       |
                       v
               Render Backend
              Python + FastAPI
                       |
           Authentication & Logic
                       |
                       v
              MongoDB Atlas
       Users, Applications, Resume
             Analysis History
```

## 📂 Project Structure

```text
CareerFlow/
│
├── index.html
├── style.css
├── script.js
├── README.md
├── LICENSE
│
└── backend/
    ├── main.py
    ├── requirements.txt
    └── .env.example
```

## 🚀 Local Installation

### 1. Clone the repository

```bash
git clone https://github.com/samm-16/CareerFlow.git
cd CareerFlow
```

### 2. Set up the backend

```bash
cd backend
python -m venv venv
```

Activate the virtual environment on Windows:

```powershell
..\venv\Scripts\Activate.ps1
```

Install dependencies:

```bash
pip install -r requirements.txt
```

### 3. Configure environment variables

Create a `.env` file inside the backend folder.

```env
MONGODB_URI=your_mongodb_connection_string
DATABASE_NAME=CareerFlow
JWT_SECRET_KEY=your_secure_secret_key
JWT_ALGORITHM=HS256
ACCESS_TOKEN_EXPIRE_MINUTES=60
```

Replace the placeholder values with your own credentials. Never commit the `.env` file to GitHub.

### 4. Run the backend

```bash
python -m uvicorn main:app --reload
```

Backend URL:

```text
http://127.0.0.1:8000
```

Swagger API documentation:

```text
http://127.0.0.1:8000/docs
```

### 5. Run the frontend

Open a separate terminal in the project root:

```bash
python -m http.server 5500
```

Open:

```text
http://127.0.0.1:5500
```

Ensure the frontend API URL points to your local backend when running locally.

## 📈 Resume Analyzer Methodology

CareerFlow uses a skill-overlap approach to compare a resume with a job description.

The match percentage represents the overlap between detected resume skills and job description skills.

It is a baseline skill-matching tool and does not represent a complete assessment of a candidate's suitability for a job.

## 🔮 Future Enhancements

- Advanced resume parsing and NLP-based skill extraction.
- Interview preparation resources.
- Job recommendation functionality.
- Email notifications and reminders.
- Data visualization and career analytics.
- Improved resume scoring methodology.

## 👩‍💻 Developer

**Samruddhi Shirke**

Third-Year Computer Science Student

- GitHub: https://github.com/samm-16
- LinkedIn: https://www.linkedin.com/in/samruddhi-shirke-942a863a0/

## 📜 License

This project is licensed under the MIT License. See the LICENSE file for details.

## 📸 Screenshots

### Dashboard
![CareerFlow Dashboard](screenshots/dashboard.png)

### Resume Analyzer
![CareerFlow Resume Analyzer](screenshots/resume-analyzer.png)
![CareerFlow Resume Analyzer](screenshots/resume-analyzer1.png)
![CareerFlow Resume Analyzer](screenshots/resume-analyzer2.png)

