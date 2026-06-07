# AramAI — Multilingual AI Legal Assistant

> "Aram" means justice in Tamil.

AramAI is a free multilingual legal assistant built for marginalized 
communities in India. Users can ask legal questions in English or Tamil 
using text or voice and receive instant guidance with IPC section 
references, past case citations, and actionable next steps.

## Features
- English and Tamil legal Q&A
- Voice input and output (Sarvam AI)
- Conversation memory
- Complaint letter drafting + PDF download
- Fine-tuned TinyLlama 1.1B on 21,948 Indian Supreme Court cases

## Tech Stack
| Layer | Technology |
|---|---|
| Frontend | React.js, Axios, ReactMarkdown |
| Backend | FastAPI, Python 3.12 |
| AI Inference | Groq API (LLaMA 3.3 70B) |
| Fine-tuning | TinyLlama 1.1B, LoRA, PEFT, TRL |
| Voice | Sarvam AI (saarika:v2.5 + bulbul:v2) |
| PDF | ReportLab |

## Fine-Tuned Model
Hosted on HuggingFace: huggingface.co/sharugesanr/aramAI-legal  
Trained on 21,948 Indian Supreme Court case pairs using LoRA  
(only 0.36% of parameters trained — 2.25M out of 617.86M)

## Setup Instructions

### Backend
```bash
cd backend
pip install -r requirements.txt
cp .env.example .env
# Add your API keys to .env
uvicorn main:app --reload
```

### Frontend
```bash
cd frontend
npm install
npm start
```

## Project Guide
Dr. T. Hemalatha, Professor & HOD, AI&DS, PSNACET

## Team
- Sharugesan R (Lead Developer)
- Rithik P
- Keerthi Vasagan S