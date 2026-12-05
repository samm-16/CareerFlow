
import os
import re
from datetime import datetime, timedelta, timezone

from bson import ObjectId
from dotenv import load_dotenv
from fastapi import (
    FastAPI,
    HTTPException,
    Depends,
    UploadFile,
    File,
    Form
)
from fastapi.middleware.cors import CORSMiddleware
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from pydantic import BaseModel, EmailStr, Field
from pwdlib import PasswordHash

import pymongo
import pymupdf
import jwt


# --------------------------------------------------
# 1. ENVIRONMENT CONFIGURATION
# --------------------------------------------------

load_dotenv()

MONGODB_URI = os.getenv("MONGODB_URI")
DATABASE_NAME = os.getenv("DATABASE_NAME", "CareerFlow")

JWT_SECRET_KEY = os.getenv("JWT_SECRET_KEY")
JWT_ALGORITHM = os.getenv("JWT_ALGORITHM", "HS256")
ACCESS_TOKEN_EXPIRE_MINUTES = int(
    os.getenv("ACCESS_TOKEN_EXPIRE_MINUTES", "60")
)

if not MONGODB_URI:
    raise RuntimeError("MONGODB_URI is missing from .env")

if not JWT_SECRET_KEY:
    raise RuntimeError("JWT_SECRET_KEY is missing from .env")


# --------------------------------------------------
# 2. FASTAPI APPLICATION
# --------------------------------------------------

app = FastAPI(
    title="CareerFlow API",
    description="Job Application Tracker Backend",
    version="2.0.0"
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://127.0.0.1:5500",
        "http://localhost:5500",
        "http://127.0.0.1:5501",
        "http://localhost:5501",
        "https://careerflowresume.netlify.app",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# --------------------------------------------------
# 3. MONGODB CONNECTION
# --------------------------------------------------

client = pymongo.MongoClient(
    MONGODB_URI,
    serverSelectionTimeoutMS=5000
)

database = client[DATABASE_NAME]

users_collection = database["users"]
applications_collection = database["applications"]
resume_analyses_collection = database["resume_analyses"]

password_hash = PasswordHash.recommended()

# Swagger / OpenAPI Bearer authentication
security = HTTPBearer(auto_error=False)


def connect_database():
    client.admin.command("ping")


@app.on_event("startup")
def startup_event():
    connect_database()

    users_collection.create_index(
        "email",
        unique=True
    )

    applications_collection.create_index(
        [("user_id", 1), ("created_at", -1)]
    )

    resume_analyses_collection.create_index(
        [("user_id", 1), ("created_at", -1)]
    )


# --------------------------------------------------
# 4. PYDANTIC MODELS
# --------------------------------------------------

class RegisterRequest(BaseModel):
    name: str = Field(min_length=2, max_length=100)
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)


class LoginRequest(BaseModel):
    email: EmailStr
    password: str


class Application(BaseModel):
    company: str
    role: str
    location: str = ""
    jobLink: str = ""
    applicationDate: str = ""
    status: str = "Applied"
    notes: str = ""


# --------------------------------------------------
# 5. HELPER FUNCTIONS
# --------------------------------------------------

def serialize_application(application):
    return {
        "id": str(application["_id"]),
        "company": application.get("company", ""),
        "role": application.get("role", ""),
        "location": application.get("location", ""),
        "jobLink": application.get("jobLink", ""),
        "applicationDate": application.get("applicationDate", ""),
        "status": application.get("status", "Applied"),
        "notes": application.get("notes", "")
    }


def serialize_resume_analysis(analysis):
    return {
        "id": str(analysis["_id"]),
        "filename": analysis.get("filename", ""),
        "match_percentage": analysis.get("match_percentage", 0),
        "matched_skills": analysis.get("matched_skills", []),
        "missing_skills": analysis.get("missing_skills", []),
        "resume_skills": analysis.get("resume_skills", []),
        "job_skills": analysis.get("job_skills", []),
        "suggestions": analysis.get("suggestions", []),
        "created_at": analysis.get("created_at")
    }


def create_access_token(user_id):
    expire = datetime.now(timezone.utc) + timedelta(
        minutes=ACCESS_TOKEN_EXPIRE_MINUTES
    )

    payload = {
        "sub": str(user_id),
        "exp": expire
    }

    return jwt.encode(
        payload,
        JWT_SECRET_KEY,
        algorithm=JWT_ALGORITHM
    )


# --------------------------------------------------
# 6. AUTHENTICATION
# --------------------------------------------------

def get_current_user(
    credentials: HTTPAuthorizationCredentials = Depends(security)
):
    if credentials is None:
        raise HTTPException(
            status_code=401,
            detail="Authorization token is missing"
        )

    try:
        # Extract token from the Bearer credentials
        token = credentials.credentials

        # Decode and verify JWT
        payload = jwt.decode(
            token,
            JWT_SECRET_KEY,
            algorithms=[JWT_ALGORITHM]
        )

        user_id = payload.get("sub")

        if not user_id or not ObjectId.is_valid(user_id):
            raise HTTPException(
                status_code=401,
                detail="Invalid login token"
            )

    except HTTPException:
        raise

    except jwt.ExpiredSignatureError:
        raise HTTPException(
            status_code=401,
            detail="Login expired. Please log in again."
        )

    except jwt.InvalidTokenError:
        raise HTTPException(
            status_code=401,
            detail="Invalid login token"
        )

    user = users_collection.find_one(
        {"_id": ObjectId(user_id)}
    )

    if not user:
        raise HTTPException(
            status_code=401,
            detail="User not found"
        )

    return user


# --------------------------------------------------
# 7. HOME AND HEALTH
# --------------------------------------------------

@app.get("/")
def home():
    return {
        "message": "Welcome to CareerFlow API",
        "project": "CareerFlow"
    }


@app.get("/health")
def health():
    try:
        connect_database()

        return {
            "status": "healthy",
            "database": "connected",
            "project": "CareerFlow"
        }

    except Exception:
        raise HTTPException(
            status_code=503,
            detail="Database connection failed"
        )


# --------------------------------------------------
# 8. USER REGISTRATION
# --------------------------------------------------

@app.post("/auth/register")
def register_user(data: RegisterRequest):
    try:
        connect_database()

        email = data.email.lower()

        existing_user = users_collection.find_one(
            {"email": email}
        )

        if existing_user:
            raise HTTPException(
                status_code=409,
                detail="Email is already registered"
            )

        hashed_password = password_hash.hash(data.password)

        user = {
            "name": data.name.strip(),
            "email": email,
            "password": hashed_password,
            "created_at": datetime.now(timezone.utc)
        }

        result = users_collection.insert_one(user)

        return {
            "message": "Registration successful",
            "user": {
                "id": str(result.inserted_id),
                "name": data.name.strip(),
                "email": email
            }
        }

    except HTTPException:
        raise

    except pymongo.errors.DuplicateKeyError:
        raise HTTPException(
            status_code=409,
            detail="Email is already registered"
        )

    except Exception as error:
        print("REGISTER ERROR:", repr(error))

        raise HTTPException(
            status_code=500,
            detail="Registration failed"
        )


# --------------------------------------------------
# 9. USER LOGIN
# --------------------------------------------------

@app.post("/auth/login")
def login_user(data: LoginRequest):
    try:
        connect_database()

        email = data.email.lower()

        user = users_collection.find_one(
            {"email": email}
        )

        if not user:
            raise HTTPException(
                status_code=401,
                detail="Invalid email or password"
            )

        if not password_hash.verify(
            data.password,
            user["password"]
        ):
            raise HTTPException(
                status_code=401,
                detail="Invalid email or password"
            )

        access_token = create_access_token(user["_id"])

        return {
            "access_token": access_token,
            "token_type": "bearer",
            "user": {
                "id": str(user["_id"]),
                "name": user.get("name", ""),
                "email": user["email"]
            }
        }

    except HTTPException:
        raise

    except Exception as error:
        print("LOGIN DEBUG ERROR:", repr(error))

        raise HTTPException(
            status_code=500,
            detail="Login failed. Check backend terminal."
        )


# --------------------------------------------------
# 10. GET LOGGED-IN USER
# --------------------------------------------------

@app.get("/auth/me")
def get_me(user=Depends(get_current_user)):
    return {
        "id": str(user["_id"]),
        "name": user.get("name", ""),
        "email": user.get("email", "")
    }


# --------------------------------------------------
# 11. GET ALL APPLICATIONS
# --------------------------------------------------

@app.get("/applications")
def get_applications(user=Depends(get_current_user)):
    try:
        applications = list(
            applications_collection.find(
                {"user_id": user["_id"]}
            ).sort("created_at", -1)
        )

        return [
            serialize_application(application)
            for application in applications
        ]

    except Exception as error:
        print("GET APPLICATIONS ERROR:", repr(error))

        raise HTTPException(
            status_code=500,
            detail="Could not retrieve applications"
        )


# --------------------------------------------------
# 12. ADD APPLICATION
# --------------------------------------------------

@app.post("/applications")
def add_application(
    data: Application,
    user=Depends(get_current_user)
):
    try:
        application_data = data.model_dump()

        application_data["user_id"] = user["_id"]
        application_data["created_at"] = datetime.now(timezone.utc)

        result = applications_collection.insert_one(
            application_data
        )

        application_data["_id"] = result.inserted_id

        return {
            "message": "Application added successfully",
            "application": serialize_application(application_data)
        }

    except Exception as error:
        print("ADD APPLICATION ERROR:", repr(error))

        raise HTTPException(
            status_code=500,
            detail="Could not add application"
        )


# --------------------------------------------------
# 13. GET SINGLE APPLICATION
# --------------------------------------------------

@app.get("/applications/{application_id}")
def get_application(
    application_id: str,
    user=Depends(get_current_user)
):
    if not ObjectId.is_valid(application_id):
        raise HTTPException(
            status_code=400,
            detail="Invalid application ID"
        )

    application = applications_collection.find_one({
        "_id": ObjectId(application_id),
        "user_id": user["_id"]
    })

    if not application:
        raise HTTPException(
            status_code=404,
            detail="Application not found"
        )

    return serialize_application(application)


# --------------------------------------------------
# 14. UPDATE APPLICATION
# --------------------------------------------------

@app.put("/applications/{application_id}")
def update_application(
    application_id: str,
    data: Application,
    user=Depends(get_current_user)
):
    if not ObjectId.is_valid(application_id):
        raise HTTPException(
            status_code=400,
            detail="Invalid application ID"
        )

    updated_data = data.model_dump()

    result = applications_collection.update_one(
        {
            "_id": ObjectId(application_id),
            "user_id": user["_id"]
        },
        {
            "$set": updated_data
        }
    )

    if result.matched_count == 0:
        raise HTTPException(
            status_code=404,
            detail="Application not found"
        )

    return {
        "message": "Application updated successfully"
    }


# --------------------------------------------------
# 15. DELETE APPLICATION
# --------------------------------------------------

@app.delete("/applications/{application_id}")
def delete_application(
    application_id: str,
    user=Depends(get_current_user)
):
    if not ObjectId.is_valid(application_id):
        raise HTTPException(
            status_code=400,
            detail="Invalid application ID"
        )

    result = applications_collection.delete_one({
        "_id": ObjectId(application_id),
        "user_id": user["_id"]
    })

    if result.deleted_count == 0:
        raise HTTPException(
            status_code=404,
            detail="Application not found"
        )

    return {
        "message": "Application deleted successfully"
    }


# --------------------------------------------------
# 16. RESUME SKILL DICTIONARY
# --------------------------------------------------

SKILL_ALIASES = {
    "Python": ["python"],
    "Java": ["java"],
    "JavaScript": ["javascript", "js"],
    "TypeScript": ["typescript"],
    "C": ["c programming", "c language"],
    "C++": ["c++"],
    "HTML": ["html"],
    "CSS": ["css"],
    "SQL": ["sql"],
    "PHP": ["php"],
    "React": ["react", "react.js", "reactjs"],
    "Angular": ["angular"],
    "Vue.js": ["vue", "vue.js"],
    "Node.js": ["node.js", "nodejs"],
    "FastAPI": ["fastapi"],
    "Flask": ["flask"],
    "Django": ["django"],
    "MongoDB": ["mongodb"],
    "MySQL": ["mysql"],
    "PostgreSQL": ["postgresql"],
    "Git": ["git", "github"],
    "Docker": ["docker"],
    "AWS": ["aws", "amazon web services"],
    "Machine Learning": ["machine learning", "ml"],
    "Deep Learning": ["deep learning"],
    "Data Science": ["data science"],
    "Data Analysis": ["data analysis"],
    "Pandas": ["pandas"],
    "NumPy": ["numpy"],
    "Scikit-learn": ["scikit-learn", "sklearn"],
    "TensorFlow": ["tensorflow"],
    "PyTorch": ["pytorch"],
    "Matplotlib": ["matplotlib"],
    "Seaborn": ["seaborn"],
    "Power BI": ["power bi"],
    "Tableau": ["tableau"],
    "Excel": ["excel", "microsoft excel"],
    "Statistics": ["statistics", "statistical analysis"],
    "Exploratory Data Analysis": [
        "exploratory data analysis",
        "eda"
    ],
    "Computer Vision": ["computer vision"],
    "Artificial Intelligence": [
        "artificial intelligence",
        "ai"
    ],
    "Generative AI": ["generative ai", "genai"],
    "Large Language Models": [
        "large language models",
        "llm",
        "llms"
    ],
    "ETL": ["etl"],
    "Data Cleaning": ["data cleaning"],
    "Apache Spark": ["apache spark", "pyspark"],
    "Hadoop": ["hadoop"],
    "Agile": ["agile"],
    "Scrum": ["scrum"],
    "Unit Testing": ["unit testing"],
    "API Development": [
        "api development",
        "rest api",
        "restful api"
    ],
    "Problem Solving": ["problem solving"],
    "Communication": ["communication skills"]
}


def detect_skills(text):
    text = text.lower()
    found_skills = []

    for skill, aliases in SKILL_ALIASES.items():
        for alias in aliases:
            pattern = (
                r"(?<![a-z0-9+#])"
                + re.escape(alias.lower())
                + r"(?![a-z0-9+#])"
            )

            if re.search(pattern, text):
                found_skills.append(skill)
                break

    return sorted(set(found_skills))


# --------------------------------------------------
# 17. RESUME ANALYSIS SUGGESTIONS
# --------------------------------------------------

def generate_suggestions(
    matched_skills,
    missing_skills,
    resume_skills,
    job_skills
):
    suggestions = []

    if not resume_skills:
        suggestions.append(
            "No recognized technical skills were found. "
            "Check that your resume contains readable text."
        )

    if missing_skills:
        suggestions.append(
            "Review the job description and consider adding "
            "relevant missing skills if you genuinely possess them."
        )

    if job_skills and len(matched_skills) / len(job_skills) < 0.5:
        suggestions.append(
            "Your resume has limited skill overlap with this job description. "
            "Highlight relevant projects and experience."
        )

    if len(matched_skills) > 0:
        suggestions.append(
            "Make sure your matched skills are supported by real "
            "projects, experience, or certifications."
        )

    if not suggestions:
        suggestions.append(
            "Your resume contains several skills relevant to this job. "
            "Continue improving your project descriptions and achievements."
        )

    return suggestions


# --------------------------------------------------
# 18. RESUME ANALYZER
# --------------------------------------------------

MAX_RESUME_SIZE = 5 * 1024 * 1024
MAX_RESUME_PAGES = 20
MAX_JOB_DESCRIPTION_LENGTH = 20000


@app.post("/resume/analyze")
async def analyze_resume(
    file: UploadFile = File(...),
    job_description: str = Form(...),
    user=Depends(get_current_user)
):
    try:
        connect_database()

        if not file.filename or not file.filename.lower().endswith(".pdf"):
            raise HTTPException(
                status_code=400,
                detail="Only PDF resumes are supported"
            )

        if file.content_type != "application/pdf":
            raise HTTPException(
                status_code=400,
                detail="Please upload a valid PDF file"
            )

        job_description = job_description.strip()

        if not job_description:
            raise HTTPException(
                status_code=400,
                detail="Job description cannot be empty"
            )

        if len(job_description) > MAX_JOB_DESCRIPTION_LENGTH:
            raise HTTPException(
                status_code=400,
                detail="Job description is too long"
            )

        pdf_bytes = await file.read(MAX_RESUME_SIZE + 1)

        if len(pdf_bytes) > MAX_RESUME_SIZE:
            raise HTTPException(
                status_code=413,
                detail="Resume must be smaller than 5 MB"
            )

        if not pdf_bytes.startswith(b"%PDF-"):
            raise HTTPException(
                status_code=400,
                detail="Uploaded file is not a valid PDF"
            )

        try:
            document = pymupdf.open(
                stream=pdf_bytes,
                filetype="pdf"
            )

            if document.needs_pass:
                document.close()
                raise HTTPException(
                    status_code=400,
                    detail="Password-protected PDFs are not supported"
                )

            if len(document) == 0:
                document.close()
                raise HTTPException(
                    status_code=400,
                    detail="PDF contains no pages"
                )

            if len(document) > MAX_RESUME_PAGES:
                document.close()
                raise HTTPException(
                    status_code=400,
                    detail="Resume cannot exceed 20 pages"
                )

            resume_text = "\n".join(
                page.get_text()
                for page in document
            )

            document.close()

        except HTTPException:
            raise

        except Exception:
            raise HTTPException(
                status_code=400,
                detail="Could not read the PDF file"
            )

        if len(resume_text.strip()) < 30:
            raise HTTPException(
                status_code=400,
                detail=(
                    "Could not extract readable text. "
                    "Scanned image-only PDFs are not supported yet."
                )
            )

        resume_skills = detect_skills(resume_text)
        job_skills = detect_skills(job_description)

        matched_skills = sorted(
            set(resume_skills) & set(job_skills)
        )

        missing_skills = sorted(
            set(job_skills) - set(resume_skills)
        )

        if job_skills:
            match_percentage = round(
                len(matched_skills) / len(job_skills) * 100,
                2
            )
        else:
            match_percentage = 0

        suggestions = generate_suggestions(
            matched_skills,
            missing_skills,
            resume_skills,
            job_skills
        )

        analysis_data = {
            "user_id": user["_id"],
            "filename": file.filename,
            "match_percentage": match_percentage,
            "matched_skills": matched_skills,
            "missing_skills": missing_skills,
            "resume_skills": resume_skills,
            "job_skills": job_skills,
            "suggestions": suggestions,
            "created_at": datetime.now(timezone.utc)
        }

        result = resume_analyses_collection.insert_one(
            analysis_data
        )

        analysis_data["_id"] = result.inserted_id

        return {
            "message": "Resume analysis completed",
            "analysis": serialize_resume_analysis(analysis_data)
        }

    except HTTPException:
        raise

    except Exception as error:
        print("RESUME ANALYSIS ERROR:", repr(error))

        raise HTTPException(
            status_code=500,
            detail="Resume analysis failed"
        )

    finally:
        await file.close()


# --------------------------------------------------
# 19. GET RESUME ANALYSIS HISTORY
# --------------------------------------------------

@app.get("/resume/history")
def get_resume_history(user=Depends(get_current_user)):
    try:
        connect_database()

        analyses = list(
            resume_analyses_collection.find(
                {"user_id": user["_id"]}
            ).sort("created_at", -1).limit(50)
        )

        return [
            serialize_resume_analysis(item)
            for item in analyses
        ]

    except Exception as error:
        print("RESUME HISTORY ERROR:", repr(error))

        raise HTTPException(
            status_code=500,
            detail="Could not retrieve resume analysis history"
        )


# --------------------------------------------------
# 20. GET ONE RESUME ANALYSIS
# --------------------------------------------------

@app.get("/resume/history/{analysis_id}")
def get_resume_analysis(
    analysis_id: str,
    user=Depends(get_current_user)
):
    if not ObjectId.is_valid(analysis_id):
        raise HTTPException(
            status_code=400,
            detail="Invalid analysis ID"
        )

    analysis = resume_analyses_collection.find_one({
        "_id": ObjectId(analysis_id),
        "user_id": user["_id"]
    })

    if not analysis:
        raise HTTPException(
            status_code=404,
            detail="Resume analysis not found"
        )

    return serialize_resume_analysis(analysis)


# --------------------------------------------------
# 21. DELETE RESUME ANALYSIS
# --------------------------------------------------

@app.delete("/resume/history/{analysis_id}")
def delete_resume_analysis(
    analysis_id: str,
    user=Depends(get_current_user)
):
    if not ObjectId.is_valid(analysis_id):
        raise HTTPException(
            status_code=400,
            detail="Invalid analysis ID"
        )

    result = resume_analyses_collection.delete_one({
        "_id": ObjectId(analysis_id),
        "user_id": user["_id"]
    })

    if result.deleted_count == 0:
        raise HTTPException(
            status_code=404,
            detail="Resume analysis not found"
        )

    return {
        "message": "Resume analysis deleted successfully"
    }
